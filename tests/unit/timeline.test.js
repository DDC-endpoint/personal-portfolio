import { ENTRIES, litCount, circuitPoints, traceAt, counterYear, padLabel, reachableEnd } from "@/lib/timeline";

// Entries are looked up by title, so inserting one can't shift the others.
const entry = (title) => ENTRIES.find((e) => e.title === title);

test("fourteen entries, oldest first, the leadership roles placed by their years", () => {
  expect(ENTRIES.map((e) => `${e.year} · ${e.title}`)).toEqual([
    "2018 · Where it began",
    "2020 · Video games as a hobby",
    "2022–2024 · Edexcel A-Levels",
    "2022–2023 · Senior Prefect",
    "2022–2023 · Club President",
    "2023–2024 · Assistant District Interact Secretary",
    "2024–2025 · Head Prefect",
    "2024–2025 · District Interact Representative",
    "2024 · First lines of code",
    "Sep 2025 · Began BSc (Hons) Computer Science",
    "2025–2026 · Completed first year",
    "Sep 2026 · Began second year",
    "2026 · Personal Dashboard",
    "2026 · This portfolio",
  ]);
  expect(entry("Head Prefect")).toEqual({
    year: "2024–2025",
    title: "Head Prefect",
    place: "St. Joseph's College, Colombo 10",
    detail: "Led the student body as Head Prefect in the year after my A-Levels.",
    badge: "Leadership",
  });
});

test("exactly five milestones carry the Leadership badge", () => {
  const badged = ENTRIES.filter((e) => e.badge === "Leadership").map((e) => e.title);
  expect(badged).toEqual([
    "Senior Prefect",
    "Club President",
    "Assistant District Interact Secretary",
    "Head Prefect",
    "District Interact Representative",
  ]);
  for (const e of ENTRIES) if (e.badge !== undefined) expect(e.badge).toBe("Leadership");
});

test("titles are unique", () => {
  const titles = ENTRIES.map((e) => e.title);
  expect(new Set(titles).size).toBe(titles.length);
});

test("years are non-decreasing by counterYear", () => {
  const years = ENTRIES.map(counterYear).map(Number);
  for (let i = 1; i < years.length; i++) expect(years[i]).toBeGreaterThanOrEqual(years[i - 1]);
});

test("copy is verbatim from copy.md", () => {
  expect(entry("Where it began")).toEqual({
    year: "2018",
    title: "Where it began",
    place: "Self-taught · Scratch, Micro:bit & Arduino",
    detail: "My first taste of making things: block-coding in Scratch, then wiring up a Micro:bit and an Arduino.",
  });
  expect(entry("Edexcel A-Levels").detail).toBe(
    "Pearson Edexcel IAL in Mathematics, Physics and Chemistry, alongside serving as Senior Prefect and Interact Club President."
  );
  expect(entry("This portfolio").detail).toBe(
    "Designed and built this site as a living journal of my work. I'll keep refining it through the rest of university."
  );
  for (const e of ENTRIES) {
    expect(e.year).not.toMatch(/—| - /); // ranges use an en dash
    expect(e.detail).not.toMatch(/—/);
  }
});

test("litCount counts thresholds at or below progress", () => {
  expect(litCount(0.5, [0.1, 0.4, 0.6])).toBe(2);
  expect(litCount(0.4, [0.1, 0.4, 0.6])).toBe(2);
  expect(litCount(1, [0.1, 0.4, 0.6])).toBe(3);
  expect(litCount(0, [0.1, 0.4, 0.6])).toBe(0);
  expect(litCount(0.5, [])).toBe(0);
});

// The circuit trace (Damian): it meets every milestone's pad on the rail's
// axis and jogs out to a side lane between pads with 45° bends, alternating
// sides, so it reads as a circuit-board track.
test("the trace meets every pad on the axis and runs top to bottom", () => {
  const pts = circuitPoints([100, 300, 500], 600, 12);
  expect(pts[0]).toEqual([0, 0]);
  expect(pts.at(-1)).toEqual([0, 600]);
  for (const y of [100, 300, 500]) expect(pts).toContainEqual([0, y]);
  for (let i = 1; i < pts.length; i++) expect(pts[i][1]).toBeGreaterThanOrEqual(pts[i - 1][1]);
});

test("between pads the trace jogs to alternating lanes at 45°", () => {
  const pts = circuitPoints([100, 300, 500], 600, 12);
  expect(traceAt(pts, 200)).toBe(12);
  expect(traceAt(pts, 400)).toBe(-12);
  for (let i = 1; i < pts.length; i++) {
    const dx = Math.abs(pts[i][0] - pts[i - 1][0]), dy = pts[i][1] - pts[i - 1][1];
    if (dx) expect(dx).toBe(dy);
  }
});

test("traceAt follows the trace and stays on the axis past its ends", () => {
  const pts = circuitPoints([100, 300], 400, 12);
  expect(traceAt(pts, 100)).toBe(0);
  expect(traceAt(pts, 300)).toBe(0);
  expect(traceAt(pts, -5)).toBe(0);
  expect(traceAt(pts, 999)).toBe(0);
  expect(traceAt(pts, 124)).toBe(6); // halfway along the first bend
});

test("pads too close for a jog are joined straight", () => {
  const pts = circuitPoints([100, 120], 200, 12);
  expect(traceAt(pts, 110)).toBe(0);
});

test("the counter shows each entry's first year", () => {
  expect(ENTRIES.map(counterYear)).toEqual([
    "2018", "2020", "2022", "2022", "2022", "2023", "2024", "2024", "2024", "2025", "2025", "2026", "2026", "2026",
  ]);
});

test("pads are labelled P01 to P14", () => {
  expect(padLabel(0)).toBe("P01");
  expect(padLabel(9)).toBe("P10");
  expect(padLabel(13)).toBe("P14");
});

// The circuit's raw scroll progress runs from the list top at 70% down the
// screen to the list end at 55%. Near the page end the second point may be
// out of reach; reachableEnd is the progress at the page's maximum scroll.
test("reachableEnd is 1 when the end offset can be scrolled to", () => {
  expect(reachableEnd({ top: 2000, height: 800, vh: 1000, maxScroll: 5000 })).toBe(1);
});

test("reachableEnd is the progress at the bottom of the page otherwise", () => {
  // y0 = 2000 - 700 = 1300, y1 = 2800 - 550 = 2250; max scroll 2000
  expect(reachableEnd({ top: 2000, height: 800, vh: 1000, maxScroll: 2000 })).toBeCloseTo(700 / 950);
});

test("reachableEnd never goes to 0", () => {
  expect(reachableEnd({ top: 2000, height: 800, vh: 1000, maxScroll: 0 })).toBeGreaterThan(0);
});
