// Compare the local catalogue entry with the full public JPEG, regardless of zoom.
export async function verifiedPhotoBytes(photo, signal) {
  const res = await fetch(photo.file, { signal, redirect: 'error', credentials: 'omit' });
  if (!res.ok) throw Error();
  const bytes = await res.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== photo.sha256) throw Error();
  return bytes;
}

export async function photoData(photo, signal) {
  const bytes = await verifiedPhotoBytes(photo, signal);
  return new Promise((resolve, reject) => {
    const file = new FileReader();
    file.onload = () => resolve(file.result);
    file.onerror = reject;
    file.readAsDataURL(new Blob([bytes], {type:'image/jpeg'}));
  });
}
