import type { MetricGridArtifact } from "@/lib/artifacts/types";

const toneStyles = {
  neutral: "border-line",
  info: "border-sky",
  success: "border-success/50",
  warning: "border-warning/50",
  danger: "border-danger/50",
};

const progressStyles = {
  neutral: "bg-ink",
  info: "bg-ink",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

function formatValue(value: number, precision?: number) {
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: precision ?? 2,
    minimumFractionDigits: precision ?? 0,
  }).format(value);
}

export function MetricGrid({ artifact }: { artifact: MetricGridArtifact }) {
  return (
    <section aria-labelledby={`${artifact.id}-title`} className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <h3 id={`${artifact.id}-title`} className="min-w-0 break-words text-base font-bold [overflow-wrap:anywhere]">{artifact.title}</h3>
      <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {artifact.data.metrics.map((metric) => {
          const tone = metric.tone ?? "neutral";
          return (
            <div key={metric.key} className={`min-w-0 rounded-xl border bg-canvas/60 p-4 ${toneStyles[tone]}`}>
              <dt className="min-w-0 break-words text-sm font-medium text-muted [overflow-wrap:anywhere]">{metric.label}</dt>
              <dd className="tabular mt-1 min-w-0 break-words text-3xl font-bold tracking-tight text-ink [overflow-wrap:anywhere]">
                {formatValue(metric.value, metric.precision)}
                {metric.unit ? <span className="ml-1 text-base font-semibold text-muted">{metric.unit}</span> : null}
              </dd>
              {metric.progress !== undefined ? (
                <dd className="mt-3">
                  <div
                    role="progressbar"
                    aria-label={metric.progressLabel ?? metric.label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(metric.progress * 100)}
                    className="h-2 overflow-hidden rounded-full bg-line"
                  >
                    <div className={`h-full rounded-full ${progressStyles[tone]}`} style={{ width: `${metric.progress * 100}%` }} />
                  </div>
                </dd>
              ) : null}
              {metric.description ? <dd className="mt-2 min-w-0 break-words text-xs leading-relaxed text-muted [overflow-wrap:anywhere]"><p>{metric.description}</p></dd> : null}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
