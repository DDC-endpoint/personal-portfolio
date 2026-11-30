import { MENU_FADE, easeCss } from "@/lib/menuFade";

test("the fades as CSS", () => {
  expect(easeCss(MENU_FADE.in)).toBe("cubic-bezier(0.22,1,0.36,1)");
  expect(easeCss(MENU_FADE.out)).toBe("cubic-bezier(0.25,0.1,0.25,1)");
});
