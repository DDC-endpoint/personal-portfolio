// Public images with a long cache. next.config.mjs hashes every file under
// public/hero, public/projects and public/photography at build time and
// serves those folders as immutable for a year; each URL carries its file's
// hash, so a replaced image is a new URL and shows at once, while a return
// visit never re-checks an unchanged one (the live site revalidated every
// image on every visit). Without the map (unit tests) the path is bare.
const versions = JSON.parse(process.env.ASSET_VERSIONS || "{}");

// The map's keys are the files' own names; a caller may pass the path
// URL-encoded (lib/lens.js: "IMG_… (1).jpg" as "IMG_…%20(1).jpg"), so the
// decoded path is looked up too. The URL keeps the caller's spelling.
const key = (path) => {
  if (Object.hasOwn(versions, path)) return path;
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
};

export const asset = (path) => {
  const v = versions[key(path)];
  return v ? `${path}?v=${v}` : path;
};

// Whether the build found the file (always false without the map).
export const hasAsset = (path) => Object.hasOwn(versions, key(path));
