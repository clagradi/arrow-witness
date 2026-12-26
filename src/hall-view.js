import {hallComparison,changedChecks} from './hall-comparison.js';
import {credit,photoFinding} from './field-envelope.js';
import {candidateLabel,reasons} from './field.js';

// Only for the built-in exercise, after the reader commits. A file imported
// from another browser cannot authenticate the site, photo or hall reference.
export function hallView(locked, decision, ask) {
  return `<div id="hall-view">
    <section class="trail-card" aria-labelledby="trail-title">
      <div class="trail-photo"><img alt="Upper Wonderland board points right to Longmire, 2.0. Lower Rampart Ridge board points left to Longmire, 3.0."></div>
      <div class="trail-source">
        <p class="meta">Mt Rainier · NPS photo</p>
        <h3 id="trail-title">Two ways to Longmire</h3>
        <div class="trail-line"><span>Wonderland</span><strong>2.0 →</strong></div>
        <div class="trail-line"><span>Rampart Ridge</span><strong>← 3.0</strong></div>
        <details id="trail-sources">
          <summary>Is the trail sign wrong?</summary>
          <p>There is no proof of an error. The <a href="https://www.nps.gov/places/wonderland-trail-longmire-trailhead.htm" target="_blank" rel="noopener noreferrer">NPS trail guide</a> describes both routes. The boards face different ways. Their arrows alone cannot tell you where to turn.</p>
          <p>One number needs checking. The <a href="${credit.source}" target="_blank" rel="noopener noreferrer">2020 photo</a> shows 2.0 on Wonderland, with no unit visible. The <a href="https://www.nps.gov/mora/planyourvisit/upload/Longmire-Winter-Trails-1-30-26_508-2.pdf#page=1" target="_blank" rel="noopener noreferrer">2026 winter map</a> shows 1.5 along that branch. The guide gives a 0.1-mile spur and about 1.9 miles to the junction.</p>
          <p>Check where each measurement starts and ends before comparing distances. This exercise cannot establish trail conditions.</p>
        </details>
      </div>
    </section>
    <div class="hall-desk">
      <p class="review-venue meta">Training hall · Fictional walk</p>
      <h3 id="hall-question">Can both arrows work?</h3>
      <p>Keep both arrows at A. Change the passage from B. A walk passes only if every choice works.</p>
      <div class="hall-modes" role="group" aria-label="Passage from B in the fictional hall">
        <button data-hall="loop" aria-pressed="true">Loop</button>
        <button data-hall="level" aria-pressed="false">Level exit</button>
        <button data-hall="stairs" aria-pressed="false">Stairs</button>
      </div>
      <div id="hall-proof" aria-live="polite" aria-atomic="true"></div>
      <details id="hall-changes"><summary>Where does a missed arrow matter?</summary>
        <p>Two walks in three halls. Each check compares a reading with both arrows on the same layout.</p>
        <div id="hall-change-list"></div>
      </details>
      <section id="hall-choice" aria-label="Decision for the original loop">
        <div class="meta">Your decision · Original loop</div>
        <div class="review-reference"><p class="training-finding">${photoFinding(locked)}</p></div>
        ${decision}
        ${ask}
      </section>
    </div>
  </div>`;
}

function diagram({id,plan}) {
  const edge = plan.nodes.find(n=>n.id==='B').edges.straight;
  const loop = id==='loop';
  const accent = loop?'#fda486':edge.stairs?'#ffda4c':'#84e1bc';
  const path = loop?'M328 86V110Q328 124 314 124H213Q199 124 199 110V88':
    edge.stairs?'M328 86V103H286V111H256V119H226V127H84Q70 127 70 113V88':
    'M328 86V111Q328 125 314 125H84Q70 125 70 111V88';
  return `<svg class="hall-plan" viewBox="0 0 398 150" fill="none" aria-hidden="true">
    <g font-size="15" font-weight="650" fill="#fffefa" text-anchor="middle">
      <text x="70" y="27">Exit</text><text x="199" y="27">Entrance</text><text x="328" y="27">Passage</text>
      <text x="135" y="50" fill="#84e1bc">24 m</text><text x="263" y="50">8 m</text>
    </g>
    <g stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M179 65H97m8-7-8 7 8 7" stroke="#84e1bc"/>
      <path d="M219 65H301m-8-7 8 7-8 7" stroke="#fffefa"/>
      <path d="${path}m-7 8 7-8 7 8" stroke="${accent}"/>
      <path d="M55 65l10 10 20-20" stroke="#84e1bc"/>
    </g>
    <g text-anchor="middle" fill="#172d31" font-size="17" font-weight="730">
      <circle cx="199" cy="65" r="18" fill="#fffefa"/><text x="199" y="71">A</text>
      <circle cx="328" cy="65" r="18" fill="${accent}"/><text x="328" y="71">B</text>
    </g>
    <text x="${loop?263:138}" y="115" font-weight="650" font-size="15" fill="${accent}" text-anchor="middle">${edge.meters} m</text>
  </svg>`;
}

const explain = {
  loop:'Right sends visitors back to A. They can repeat the loop forever.',
  level:'Both choices reach the exit on level paths. Each walk is 24 m.',
  stairs:'Both choices reach the exit, but the right branch has stairs. A step-free visitor could get stuck.'
};

function comparison(item,locked,draft) {
  const {reference:key} = item;
  const score = data=>data.passed+'/'+data.starts;
  const row = (title,arrows,reading)=>`<li><span>${title} · ${candidateLabel(arrows)}</span><strong>${score(reading)} pass</strong></li>`;
  const detail = key.minimum===0 ? 'No sign changes needed' : 'At least '+key.minimum+' sign change needed';
  return `<div class="hall-diagram">${diagram(item)}
    <div class="hall-score"><strong>${score(key)} pass</strong><span>${detail}</span></div></div>
    <p class="hall-why">${explain[item.id]}</p>
    <div class="hall-outcomes"><span>Standard · ${reasons[key.reasons[0]]}</span><span>Step-free · ${reasons[key.reasons[1]]}</span></div>
    <ul class="hall-readings">${row('You',locked,item.locked)}${item.draft?row('Nebius',draft,item.draft):''}</ul>`;
}

const hallLabels = {loop:'Loop',level:'Level exit',stairs:'Stairs'};
const walkLabels = {walk:'standard',ramp:'step-free'};

function consequences(layouts,reader,arrows) {
  const {total,falsePasses,missedPasses}=changedChecks(layouts,reader);
  const affected=falsePasses.length+missedPasses.length;
  const exact=arrows.length===2&&arrows.includes('left')&&arrows.includes('right');
  const name=reader==='locked'?'You':'Nebius';
  const lines=checks=>checks.map(c=>hallLabels[c.layout]+' · '+walkLabels[c.walk]).join(', ');
  const verdict=affected===0?(exact?'Both arrows found. All outcomes match.':'Same outcomes, different arrows. A matching score cannot confirm a reading.'):
    (falsePasses.length?'False passes: '+lines(falsePasses)+'. ':'')+
    (missedPasses.length?'Lost passes: '+lines(missedPasses)+'.':'');
  return `<div><strong>${name} · ${affected}/${total} results changed</strong><p>${verdict}</p></div>`;
}

// The preview never changes a reading, starts a request or writes an event.
// Recompute the same three layouts if the operator requests a model draft.
export function mountHallView(root,locked,photo) {
  root.querySelector('.trail-photo img').src=photo;
  const buttons = [...root.querySelectorAll('[data-hall]')];
  const proof = root.querySelector('#hall-proof');
  let active='loop', draft=null, layouts=hallComparison({locked});
  const update = () => {
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.hall===active));
    proof.innerHTML=comparison(layouts.find(item=>item.id===active), locked, draft);
    root.querySelector('#hall-change-list').innerHTML=consequences(layouts,'locked',locked)+
      (draft!==null?consequences(layouts,'draft',draft):'');
  };
  for (const button of buttons) button.onclick=()=>{active=button.dataset.hall;update()};
  update();
  return arrows=>{
    draft=arrows;
    layouts=hallComparison({locked,draft});
    update();
    const jump=document.createElement('button');
    jump.id='compare-all-halls';
    jump.className='outline';
    jump.textContent='Compare the draft across all three halls';
    jump.onclick=()=>{
      const changes=root.querySelector('#hall-changes');
      changes.open=true;
      changes.querySelector('summary').focus({preventScroll:true});
      changes.scrollIntoView({block:'center'});
    };
    root.querySelector('#opinion-result').after(jump);
  };
}
