// Damian's own signature, "Ddi" over a doubled-back underline, as smooth
// pen strokes in drawing order (hand-fitted cubic curves, not a pixel trace,
// so the line draws steadily). Damian chose to publish his real signature
// (2026-12-01). Each stroke: its part, its length and its path, in viewBox
// units.
export const SIGNATURE = {
  viewBox: [0, 0, 1200, 513],
  stroke: 14,
  strokes: [
    { part: "stem", len: 246, d: "M165 33C175 43 181 58 182 83C184 143 183 223 185 275" },
    { part: "D", len: 881, d: "M85 65C113 53 138 41 168 31C203 19 248 10 288 11C323 12 353 23 359 53C365 93 348 123 313 158C263 213 183 293 123 368C83 418 43 463 10 503" },
    { part: "di", len: 1190, d: "M465 140C441 125 408 141 391 178C375 215 385 271 426 275C455 278 475 248 480 215C483 173 461 93 464 53C466 23 479 13 486 28C496 63 493 163 498 215C502 243 513 259 529 258C553 255 588 173 623 108C613 143 596 188 595 215C594 243 621 245 643 223C661 205 676 185 688 165" },
    { part: "dot", len: 7, d: "M711 120C713 119 716 120 717 122" },
    { part: "underline", len: 1505, d: "M285 333C343 327 423 313 483 308C553 303 643 302 693 304C728 306 733 321 711 331C663 351 543 391 463 415C435 424 435 439 468 438C583 433 823 425 1190 415" },
  ],
};
