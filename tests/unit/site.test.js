import { describe, it, expect } from "vitest";
import { NAV_LINKS, NAV_PRIMARY, TALK, STATUS, HUD, VERSION, AVAILABILITY } from "../../lib/site.js";

describe("NAV_PRIMARY", () => {
  it("links Work and Services", () => {
    expect(NAV_PRIMARY.map((l) => l.href)).toEqual(["/portfolio", "/services"]);
    expect(NAV_PRIMARY.map((l) => l.label)).toEqual(["Work", "Services"]);
  });
});

describe("NAV_LINKS", () => {
  it("labels the four pages, with Portfolio relabelled Work", () => {
    expect(NAV_LINKS.map((l) => l.label)).toEqual(["Home", "Work", "Services", "Privacy"]);
  });

  it("keeps the hrefs", () => {
    expect(NAV_LINKS.map((l) => l.href)).toEqual(["/", "/portfolio", "/services", "/privacy"]);
  });
});

describe("TALK", () => {
  it("points at the contact section", () => {
    expect(TALK).toEqual({ href: "/#contact", label: "Let's talk" });
  });
});

describe("STATUS", () => {
  it("reads Online, building websites", () => {
    expect(STATUS).toEqual({ label: "Online", activity: "Building websites" });
  });
});

describe("HUD", () => {
  it("is player P1 at level 2", () => {
    expect(HUD.player).toBe("P1");
    expect(HUD.level).toBe(2);
  });

  it("carries the level note and a 0-1 xp fraction", () => {
    expect(HUD.levelNote).toBe("Year 2, BSc (Hons) Computer Science");
    expect(HUD.xp).toBe(0.7);
  });
});

describe("VERSION", () => {
  it("is v:05", () => {
    expect(VERSION).toBe("v:05");
  });
});

describe("AVAILABILITY", () => {
  it("still exports its line until Task 28 removes the last user", () => {
    expect(AVAILABILITY).toBe("Available · 2026");
  });
});
