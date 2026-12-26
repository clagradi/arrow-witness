// Send only the full, verified public JPEG, regardless of the viewport shown to the reader.
export async function photoData(photo, signal) {
  const res = await fetch(photo.file, { signal, redirect: 'error', credentials: 'omit' });
  if (!res.ok) throw Error();
  const bytes = await res.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== photo.sha256) throw Error();
  return new Promise((resolve, reject) => {
    const file = new FileReader();
    file.onload = () => resolve(file.result);
    file.onerror = reject;
    file.readAsDataURL(new Blob([bytes], {type:'image/jpeg'}));
  });
}
