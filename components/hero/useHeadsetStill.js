"use client";
import { useEffect, useState } from "react";
import { useTier } from "@/components/three/TierProvider";
import { onReveal } from "@/lib/motion";
import { stillFailsafeMs } from "@/lib/headsetFit";

// When the headset's still (public/hero/headset-still.webp, SceneView's
// fallback in components/Hero.jsx) shows. The value goes on the stage as
// data-headset-still:
//   (none)   lite tier, reduced motion (tier "none"), no JS, and the server
//            HTML: the still shows, as it always has;
//   "wait"   the full tier: the live headset is on its way and draws itself
//            on, so the still stays hidden (the arrival's wipe must not
//            uncover a finished headset the scene then erases);
//   "shown"  the scene came late (not live by the end of ARRIVAL.draw plus
//            STILL_GRACE_S after the reveal), or the tier dropped (a slow
//            device, a lost context, a scene that failed): the still fades
//            in. A scene that goes live after this takes over from the
//            still whole (components/hero/HeadsetScene.jsx).
export function useHeadsetStill(stageRef) {
  const tier = useTier();
  const [state, setState] = useState(null);

  useEffect(() => {
    if (tier === "full") setState((s) => s ?? "wait");
    else if (tier === "lite" || tier === "none") setState((s) => (s === "wait" ? "shown" : s));
  }, [tier]);

  // The failsafe, from this arrival's reveal.
  useEffect(() => {
    if (state !== "wait") return;
    let timer;
    const off = onReveal(() => {
      timer = setTimeout(() => {
        const scene = stageRef.current?.querySelector("[data-scene]");
        if (scene?.dataset.scene !== "live") setState("shown");
      }, stillFailsafeMs());
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [state, stageRef]);

  return state;
}
