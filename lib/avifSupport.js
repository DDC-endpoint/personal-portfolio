// Whether this browser's createImageBitmap decodes AVIF (the arc's textures
// load through it: three's ImageBitmapLoader). Found once, by decoding a 2×2
// AVIF, never from the user agent; the answer is cached for the page's life.
// A <picture> makes its own choice from `type="image/avif"`; this is the
// scene's, for a loader that has no <picture>.
const TINY =
  "AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAABsAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAjbWRhdBIACgc4ADaQENBpMg4ZQmMEwAA0AACQQMkcFA==";

let found;
export function avifDecodes() {
  found ??= (async () => {
    try {
      const bytes = Uint8Array.from(atob(TINY), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/avif" }));
      bitmap.close?.();
      return true;
    } catch {
      return false;
    }
  })();
  return found;
}
