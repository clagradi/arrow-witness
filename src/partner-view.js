import { posts } from './acadia.js';
import { comparePartner, parsePartner, partnerFragment, readFragment } from './acadia-partner.js';
import { verifiedPhotoBytes } from './photo-data.js';

const $ = id => document.getElementById(id);
const exercise = 'https://clagradi.github.io/arrow-witness/pin.html';
const labels = {
  link: 'Another reader', file: 'Saved comparison', practice: 'Practice partner', device: 'Two readers on one screen',
};
const reasons = {
  open:'Reading open', different:'Readers differ', disputed:'Check against editor', match:'All agree',
};

function tally(first,second) {
  if (first === null || second === null) return 'Count on hold';
  if (first === second) return first === 0 ? 'Both get zero additions' : 'Both add ' + first + ' arrows';
  return 'First reader +' + first + ' · You +' + second;
}

function explanation(result) {
  if (result.firstAdded === null || result.secondAdded === null)
    return 'At least one arrow is unclear. Leave that pair out of the count until someone can check the carving.';
  const miss = result.rows.filter(row => row.status === 'different');
  if (miss.length && result.firstAdded === result.secondAdded) {
    const row = miss[0];
    const site = posts.find(p => p.id === row.id);
    const opposite = ['left','right'].every(turn => row.first.includes(turn) || row.second.includes(turn));
    return 'The totals match. At ' + site.letter + ', the two readers picked ' +
      (opposite ? 'opposite turns.' : 'different arrows.') + ' A total alone hides the difference.';
  }
  if (miss.length) return 'These counts use each reader’s own two arrows. Check the disputed faces before importing either set.';
  if (result.review.length) return 'Both readers made the same choice. The editor saw something else. Keep the original photos for review.';
  return 'Both readers and the editor agree on each face. Combining the records would still put an extra arrow on each post.';
}

export function setupPartner({el,arrow,words,saveJSON,answers,isLocked,inspect,refreshCount,resetReadings}) {
  let partner = null;
  let checking = null;
  let shareGeneration = 0;

  function status(message) {
    $('partner-entry').hidden = !!message;
    $('partner-active').hidden = !message;
    $('partner-status').textContent = message;
    refreshCount();
  }
  function forget() {
    checking?.abort();
    checking = null;
    partner = null;
    if (location.hash.startsWith('#second=')) history.replaceState(null,'',location.pathname + location.search);
    $('partner-error').textContent = '';
    status('');
  }
  async function load(hash, file) {
    if (isLocked() || checking || partner || handoff.open) return;
    $('partner-error').textContent = '';
    const controller = new AbortController();
    checking = controller;
    if (location.hash.startsWith('#second=') && location.hash !== hash)
      history.replaceState(null,'',location.pathname + location.search);
    status('Checking the comparison…');
    let validData = false;
    try {
      if (file && file.size > 65_536) throw Error();
      const candidate = file ? parsePartner(await file.text()) : readFragment(hash);
      if (checking !== controller || !candidate) return;
      validData = true;
      status('Checking both photographs…');
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(12_000)]);
      await Promise.all(posts.slice(0,2).map(p => verifiedPhotoBytes(p,signal)));
      if (checking !== controller || isLocked()) return;
      partner = candidate;
    } catch {
      if (checking !== controller) return;
      controller.abort();
      $('partner-error').textContent = validData ?
        'Could not verify both photographs. Reopen the exercise or read solo.' :
        file ? 'Choose an Acadia comparison saved here, up to 64 KiB. Open observation sheets under “Check your own survey”.' :
          'This comparison link is incomplete or out of date. Ask for a new link or read solo.';
    } finally {
      if (checking === controller) {
        checking = null;
        status(partner ? labels[partner.kind] + ' · First choices hidden until you compare.' : '');
        if (document.activeElement === document.body && (file || hash === '#second=practice') && partner)
          $('partner-status').focus({preventScroll:true});
      }
    }
  }
  function openLink() {
    if (!/^#second(?:=|$|[&#])/.test(location.hash)) return;
    // Never swap another reader into a comparison that has already started.
    if (isLocked() || checking || partner || handoff.open) return;
    load(location.hash);
  }
  window.addEventListener('hashchange',openLink);
  $('partner-open').onclick = () => $('partner-file').click();
  $('partner-file').onchange = e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) load(null,file);
  };
  $('practice').onclick = () => load('#second=practice');
  $('partner-exit').onclick = () => {
    forget();
    $('practice').focus({preventScroll:true});
  };

  const handoff = $('device-handoff');
  let handoffStage = '';
  const canPass = () => !partner && !checking && !isLocked() && !handoff.open;
  function leaveHandoff() {
    if (handoffStage === 'ready') return;
    checking?.abort();
    checking = null;
    handoffStage = '';
    handoff.close();
    $('device-error').textContent = '';
    status('');
    $('pass-device').focus({preventScroll:true});
  }
  $('pass-device').onclick = () => {
    if (!canPass() || answers.some(value => !value)) return;
    handoffStage = 'confirm';
    handoff.dataset.stage = handoffStage;
    $('device-step').textContent = 'Two readers · One screen';
    $('device-title').textContent = 'Hide your choices?';
    $('device-copy').textContent = 'Keep your two readings hidden while someone else reads the photographs. Compare only after they have chosen. Your choices stay in this tab until you start over or close it.';
    $('device-error').textContent = '';
    $('hide-device').disabled = false;
    $('hide-device').textContent = 'Hide choices and pass';
    $('device-confirm').hidden = false;
    $('device-ready').hidden = true;
    handoff.showModal();
    $('device-title').focus({preventScroll:true});
    refreshCount();
  };
  $('cancel-device').onclick = leaveHandoff;
  handoff.addEventListener('cancel',event => {
    event.preventDefault();
    leaveHandoff();
  });
  $('hide-device').onclick = async () => {
    if (handoffStage !== 'confirm' || partner || checking || isLocked() || answers.some(value => !value)) return;
    const first = answers.map(value => [...value]);
    const controller = new AbortController();
    checking = controller;
    $('hide-device').disabled = true;
    $('hide-device').textContent = 'Checking photographs…';
    $('device-error').textContent = '';
    refreshCount();
    try {
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(12_000)]);
      await Promise.all(posts.slice(0,2).map(p => verifiedPhotoBytes(p,signal)));
      if (checking !== controller || handoffStage !== 'confirm' || isLocked()) return;
      // Reset the visible choices and zoom before another reader receives the screen.
      resetReadings();
      partner = {kind:'device',answers:first,drafts:[null,null]};
      checking = null;
      status('Your turn. The first reading stays hidden until you compare.');
      handoffStage = 'ready';
      handoff.dataset.stage = handoffStage;
      $('device-step').textContent = 'Reader 2';
      $('device-title').textContent = 'Your turn';
      $('device-copy').textContent = 'Look for Ocean Path on both signs. Choose Unsure if you can’t read an arrow. You’ll see the first reader’s choices after you compare.';
      $('device-confirm').hidden = true;
      $('device-ready').hidden = false;
      handoff.scrollTop = 0;
      $('device-title').focus({preventScroll:true});
    } catch {
      if (checking !== controller) return;
      controller.abort();
      $('device-error').textContent = 'Could not check both photographs. Your choices are unchanged. Keep reading or try again.';
    } finally {
      if (checking === controller) {
        checking = null;
        if (handoffStage === 'confirm') {
          $('hide-device').disabled = false;
          $('hide-device').textContent = 'Hide choices and pass';
        }
      }
      refreshCount();
    }
  };
  function beginSecond() {
    if (handoffStage !== 'ready') return;
    handoffStage = '';
    handoff.close();
    window.scrollTo(0,0);
    $('pair').querySelector('.choice').focus({preventScroll:true});
    refreshCount();
  }
  $('begin-device').onclick = beginSecond;
  $('finish-device').onclick = () => {
    if (handoffStage !== 'ready') return;
    forget();
    beginSecond();
  };

  function closeInvite() {
    shareGeneration++;
    $('invite').setAttribute('aria-expanded','false');
    $('invite-detail').hidden = true;
    $('partner-link').value = '';
    $('copy-message').textContent = '';
  }
  $('invite').onclick = () => {
    if (!isLocked()) return;
    if (!$('invite-detail').hidden) return closeInvite();
    $('invite').setAttribute('aria-expanded','true');
    $('invite-detail').hidden = false;
    $('partner-link').value = exercise + partnerFragment(answers);
    $('partner-link').select();
  };
  $('partner-link').onclick = () => $('partner-link').select();
  $('copy-partner').onclick = async () => {
    const link = $('partner-link');
    if (!isLocked() || !link.value) return;
    const generation = ++shareGeneration;
    try {
      await navigator.clipboard.writeText(link.value);
      if (generation === shareGeneration) $('copy-message').textContent = 'Copied. Send it to someone who hasn’t seen your answers.';
    } catch {
      if (generation !== shareGeneration) return;
      link.focus();
      link.select();
      $('copy-message').textContent = 'Link selected. Copy it using your browser.';
    }
  };

  function reading(who,value) {
    const cell = el('div','reading');
    const direction = el('b');
    direction.append(arrow(value[0] || 'unsure'), value.length ? words(value) : 'Unsure');
    cell.append(el('span','',who),direction);
    return cell;
  }
  // A second look is a separate note. A recheck must not rewrite either first impression.
  const revisits = new Map();
  function openEditor(row,index,back) {
    $('face-editor')?.remove();
    const sheet = el('fieldset');
    sheet.id = 'face-editor';
    sheet.append(el('legend','','After a closer look at ' + posts[index].letter + ', what do you see?'));
    const controls = el('div','choices');
    function finish() {
      sheet.remove();
      back.focus({preventScroll:true});
      back.closest('.face-row').scrollIntoView({block:'center'});
    }
    for (const dir of ['left','straight','right','unsure']) {
      const button = el('button','choice');
      button.append(arrow(dir),dir === 'unsure' ? 'Unsure' : words([dir]));
      button.onclick = () => {
        revisits.set(row.id,dir === 'unsure' ? [] : [dir]);
        updateReview();
        finish();
      };
      controls.append(button);
    }
    const cancel = el('button','inline','Back without a note');
    cancel.onclick = finish;
    sheet.append(controls,cancel);
    inspect(index,sheet);
  }
  function followUp(result) {
    const rechecks = result.rows.filter(row => revisits.has(row.id)).map(row => {
      const arrows = revisits.get(row.id);
      return {id:row.id, arrows, agreesWithEditor:arrows.length ? arrows[0] === row.editor[0] : null};
    });
    const stillOpen = result.review.filter(id => !rechecks.some(r => r.id === id && r.agreesWithEditor));
    return {rechecks,stillOpen};
  }
  function updateReview() {
    const result = comparePartner(partner,answers);
    const {rechecks,stillOpen} = followUp(result);
    const letters = posts.filter(p => stillOpen.includes(p.id)).map(p => p.letter);
    $('outcome').textContent = letters.length ? 'Recheck ' + letters.join(' and ') + '.' :
      rechecks.length ? 'Your recheck matches the editor.' : 'Both readers agree with the editor.';
    $('recheck-message').textContent = !rechecks.length ? '' :
      'Your original choices are intact. Both readings and your follow-up will be saved together.';
    result.rows.forEach((row,index) => {
      const note = $('note-' + index);
      if (!note) return;
      const visit = rechecks.find(r => r.id === row.id);
      note.hidden = !visit;
      if (!visit) return;
      const message = visit.agreesWithEditor === null ? 'Unsure. Ask for a clearer photo.' :
        words(visit.arrows) + (visit.agreesWithEditor ? '. Matches the editor.' : '. Still differs from the editor.');
      note.querySelector('span').textContent = 'Your recheck · ' + message;
    });
  }
  function showFace(row,index) {
    const site = posts[index];
    const item = el('div','face-row');
    item.dataset.status = row.status;
    const heading = el('h3');
    heading.append(el('b','',site.letter),site.caption);
    const trio = el('div','face-choices');
    trio.append(reading(partner.kind === 'practice' ? 'Practice' : partner.kind === 'device' ? 'Reader 1' : 'First reader',row.first),
      reading('You',row.second),reading('Editor',row.editor));
    const action = el('div','face-check');
    action.append(el('span','',reasons[row.status]));
    if (row.status !== 'match') {
      const closeUp = el('button','inline','Inspect ' + site.letter);
      closeUp.onclick = () => openEditor(row,index,closeUp);
      action.append(closeUp);
    }
    item.append(heading,trio,action);
    $('reading-table').append(item);
    if (row.status !== 'match') {
      const note = el('div','recheck-note');
      note.id = 'note-' + index;
      note.hidden = true;
      const undo = el('button','inline','Remove note');
      undo.setAttribute('aria-label','Remove note for ' + site.letter);
      undo.onclick = () => {
        revisits.delete(row.id);
        $('face-editor')?.remove();
        action.querySelector('button').focus();
        updateReview();
      };
      note.append(el('span'),undo);
      $('reading-table').append(note);
    }
  }
  function reveal() {
    $('partner-strip').hidden = true;
    if (!partner) return;
    const result = comparePartner(partner,answers);
    $('reading-source').textContent = labels[partner.kind] + ' · Ocean Path';
    $('invite-caption').textContent = 'Pass on my original choices';
    $('compare-copy').textContent = partner.kind === 'practice' ?
      'The first reading is a practice example. Compare each arrow with the carving highlighted above.' :
      partner.kind === 'device' ? 'Both of you read the same two photographs on this device. Compare your choices with the highlighted carvings.' :
      'Both photographs match the catalog files. The first reading is anonymous. A matching photo cannot verify who read it.';
    result.rows.forEach(showFace);
    updateReview();
    $('reader-totals').textContent = tally(result.firstAdded,result.secondAdded);
    $('total-note').textContent = explanation(result);
    const prior = partner.drafts.flatMap((draft,i) => draft ? [posts[i].letter + ' · ' + words(draft.arrows)] : []);
    $('previous-model').hidden = !prior.length;
    $('previous-model').textContent = prior.length ?
      'Unverified Nemotron readings supplied in the file. ' + prior.join(' / ') + '. Excluded from the comparison.' : '';
    $('save-both').onclick = () => saveJSON('acadia-two-readers.json',{
      version:1, exercise:'Acadia · Ocean Path · Two readers', firstSource:partner.kind,
      basis:'Observed choices against editor readings. Catalog images checked. Reader identity unverified. No route claim.',
      sources:posts.slice(0,2).map(({id,source,sha256}) => ({id,source,sha256})), ...result, followUp:followUp(result),
    });
    $('crosscheck').hidden = false;
  }
  function reset() {
    forget();
    closeInvite();
    revisits.clear();
    $('recheck-message').textContent = '';
    $('invite-caption').textContent = 'Invite a second reader';
    $('partner-strip').hidden = false;
    $('reading-source').textContent = 'Your readings';
    $('crosscheck').hidden = true;
    $('reading-table').replaceChildren();
    $('save-both').onclick = null;
    for (const id of ['previous-model','reader-totals','total-note','outcome','compare-copy']) $(id).textContent = '';
  }
  return {waiting: () => !!checking, hasPartner: () => !!partner, canPass, openLink, reveal, reset};
}
