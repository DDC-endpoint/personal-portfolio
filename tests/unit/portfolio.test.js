import { columnShift, delayFor, filterProjects } from "@/lib/portfolio";
import { portfolioGraph, ID } from "@/lib/structuredData";
import { SITE } from "@/lib/site";
import { PAGES } from "@/lib/pageTransition";

test("the entrance stagger: 110 ms a column, capped at 3", () => {
  expect([0, 1, 2, 3, 4, 9].map(delayFor)).toEqual([0, 110, 220, 330, 330, 330]);
});

test("filterProjects for each chip", () => {
  const titles = (f) => filterProjects(f).map((p) => p.title);
  expect(titles("all")).toHaveLength(8);
  expect(titles("client")).toEqual(["Interact District 3220", "Aloys Travels", "Danella De Cruz", "Spades Solutions"]);
  expect(titles("concept")).toEqual(["Kahatagaha Graphite"]);
  expect(titles("personal")).toEqual(["This Portfolio", "Personal Dashboard", "ai-studio"]);
  expect(titles("upcoming")).toEqual([]);
});

test("portfolioGraph: a CollectionPage whose ItemList is the eight live sites", () => {
  const [page] = portfolioGraph()["@graph"];
  expect(page).toMatchObject({
    "@type": "CollectionPage",
    "@id": ID.portfolioPage,
    url: `${SITE}/portfolio`,
    isPartOf: { "@id": ID.website },
    about: { "@id": ID.person },
  });
  const list = page.mainEntity;
  expect(list["@type"]).toBe("ItemList");
  expect(list.numberOfItems).toBe(8);
  const items = list.itemListElement;
  expect(items.map((i) => i.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(items.map((i) => i.item.name)).toEqual([
    "Interact District 3220", "Aloys Travels", "Danella De Cruz", "Spades Solutions", "Kahatagaha Graphite", "This Portfolio", "Personal Dashboard", "ai-studio",
  ]);
  for (const { item } of items) {
    expect(item["@type"]).toBe("CreativeWork");
    expect(item.url).toMatch(/^https:\/\//);
    expect(item.image).toMatch(new RegExp(`^${SITE}/projects/.+\\.webp$`));
    expect(item.creator).toEqual({ "@id": ID.person });
    expect(item.description.length).toBeGreaterThan(20);
  }
  expect(items[5].item.url).toBe(SITE);
});

test("/portfolio is one of the transition's pages", () => {
  expect(PAGES).toContain("/portfolio");
});

test("columnShift: the left column stays, the right one rises 0.18 vh over the grid", () => {
  expect(columnShift(0.5, 1, 1000)).toBe(-90);
  expect(columnShift(0.5, 0, 1000)).toBe(0);
  expect(columnShift(0, 1, 1000)).toBe(0);
  expect(columnShift(1, 1, 900)).toBeCloseTo(-162);
});
