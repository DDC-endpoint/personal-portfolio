"use client";
import { useEffect } from "react";
import { watchNear } from "@/lib/eagerNear";

// Mounted once by the site layout: starts loading the page's below-fold
// images (<img data-near loading="lazy">) one viewport early (lib/eagerNear.js).
// Pages swap their content on navigation and some images mount late, so new
// ones are picked up as they appear.
export default function NearImages() {
  useEffect(() => {
    watchNear();
    let raf = 0;
    const mo = new MutationObserver(() => {
      if (!raf) raf = requestAnimationFrame(() => ((raf = 0), watchNear()));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
