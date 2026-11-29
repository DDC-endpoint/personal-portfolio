"use client";
import dynamic from "next/dynamic";
import { Component } from "react";
import { useStageReady, useTierControl } from "./TierProvider";

// The single 3D stage (docs/v5/design.md § 7), mounted once by the site
// layout so it persists across page changes. Its code (three, fiber, drei)
// is its own chunk, fetched only on the "full" tier and only once the first
// page is revealed: the hero's first paint and LCP never wait on it. On
// "lite" or "none" it isn't mounted, so there's no canvas at all.
const StageCanvas = dynamic(() => import("./StageCanvas"), { ssr: false });

export default function Stage() {
  const ready = useStageReady();
  const control = useTierControl();
  if (!ready) return null;
  return (
    <StageBoundary onError={control.stageLost}>
      <StageCanvas />
    </StageBoundary>
  );
}

// Anything that fails in the stage (no context for the renderer, an error
// in a scene, its chunk failing to load) drops the tier to "lite" like a
// lost context does: the canvas goes and every scene shows its fallback.
// Without this the error would reach the root layout and replace the page.
class StageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
