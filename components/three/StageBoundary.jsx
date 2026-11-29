"use client";
import { Component } from "react";

// Anything that fails in the 3D code (no context for the renderer, an error
// in a scene, a 3D chunk failing to load) drops the tier to "lite" like a
// lost context does (onError is the tier's stageLost): the canvas goes and
// every scene shows its fallback. Without this the error would reach the
// root layout and replace the page. Used by Stage and by each SceneView.
export default class StageBoundary extends Component {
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
