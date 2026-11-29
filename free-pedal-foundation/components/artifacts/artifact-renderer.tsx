"use client";

import dynamic from "next/dynamic";
import { parseArtifacts } from "@/lib/artifacts";
import type { CalendarPlanArtifactData } from "@/lib/artifacts/types";
import { ArtifactErrorBoundary } from "./artifact-error-boundary";
import { CalendarPlan } from "./calendar-plan";
import { Checklist } from "./checklist";
import { DataTable } from "./data-table";
import { MetricGrid } from "./metric-grid";

const ChartArtifact = dynamic(
  () => import("./chart-artifact").then((module) => module.ChartArtifact),
  {
    ssr: false,
    loading: () => (
      <div role="status" aria-busy="true" className="h-80 animate-pulse rounded-2xl border border-line bg-paper p-5">
        Cargando gráfico…
      </div>
    ),
  },
);

export function ArtifactRenderer({
  artifacts,
  onSavePlan,
}: {
  artifacts?: unknown;
  onSavePlan?: (artifact: CalendarPlanArtifactData) => Promise<void>;
}) {
  const parsed = parseArtifacts(artifacts);
  if (parsed.length === 0) return null;

  return (
    <div className="mt-5 min-w-0 space-y-4">
      {parsed.map((artifact) => (
        <ArtifactErrorBoundary key={artifact.id} artifactTitle={artifact.title}>
          <div data-artifact-type={artifact.type} className="min-w-0">
            {artifact.type === "metric_grid" ? <MetricGrid artifact={artifact} /> : null}
            {artifact.type === "chart" ? <ChartArtifact artifact={artifact} /> : null}
            {artifact.type === "data_table" ? <DataTable artifact={artifact} /> : null}
            {artifact.type === "checklist" ? <Checklist artifact={artifact} /> : null}
            {artifact.type === "calendar_plan" ? (
              <CalendarPlan artifact={artifact} onSavePlan={onSavePlan} />
            ) : null}
          </div>
        </ArtifactErrorBoundary>
      ))}
    </div>
  );
}
