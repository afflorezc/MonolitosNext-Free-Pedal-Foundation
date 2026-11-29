"use client";

import { Component, type ReactNode } from "react";

export class ArtifactErrorBoundary extends Component<
  { children: ReactNode; artifactTitle: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div role="status" className="rounded-2xl border border-line bg-paper p-4 text-sm text-muted">
          No se pudo mostrar “{this.props.artifactTitle}”. El resto de la respuesta sigue disponible.
        </div>
      );
    }
    return this.props.children;
  }
}
