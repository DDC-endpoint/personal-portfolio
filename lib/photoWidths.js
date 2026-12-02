// The widths the Lens photos are made at (scripts/optimize-photo-sizes.mjs):
// the widths next/image served them at (its image sizes from 384 and device
// sizes up to the photo's own 1600), so every use stays at least as sharp as
// it was; the last is the photo's own width.
export const PHOTO_WIDTHS = [384, 640, 750, 828, 1080, 1200, 1600];
