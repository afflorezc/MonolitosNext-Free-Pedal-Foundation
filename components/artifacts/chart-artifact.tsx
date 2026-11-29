"use client";

import { useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartArtifactData } from "@/lib/artifacts/types";

const colors = ["#17352B", "#C94524", "#4F8296", "#8C5A16"];

type ChartRow = Record<string, string | number | undefined>;

export function ChartArtifact({ artifact }: { artifact: ChartArtifactData }) {
  const tableId = useId();
  const [showTable, setShowTable] = useState(false);
  const titleId = `${artifact.id}-title`;
  const descriptionId = `${artifact.id}-description`;
  const { chartType, series, unit } = artifact.data;

  const rows = useMemo<ChartRow[]>(() => {
    const labels = Array.from(new Set(series.flatMap((item) => item.points.map((point) => String(point.x)))));
    return labels.map((label) => {
      const row: ChartRow = { x: label };
      for (const item of series) {
        const point = item.points.find((candidate) => String(candidate.x) === label);
        row[item.key] = point?.y;
      }
      return row;
    });
  }, [series]);

  const axes = (
    <>
      <CartesianGrid stroke="#CBD5C8" strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="x" tick={{ fill: "#52665D", fontSize: 12 }} minTickGap={18} />
      <YAxis tick={{ fill: "#52665D", fontSize: 12 }} width={48} />
      <Tooltip
        contentStyle={{
          backgroundColor: "#FCFDF9",
          border: "1px solid #CBD5C8",
          borderRadius: 12,
          color: "#17352B",
          fontSize: 12,
        }}
      />
      <Legend wrapperStyle={{ fontSize: 12, color: "#52665D" }} />
    </>
  );

  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 id={titleId} className="min-w-0 break-words text-base font-bold [overflow-wrap:anywhere]">{artifact.title}</h3>
          <p id={descriptionId} className="mt-1 min-w-0 break-words text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">
            {artifact.data.description ?? `${artifact.data.yLabel ?? "Valores"}${unit ? ` en ${unit}` : ""} por ${artifact.data.xLabel ?? "categoría"}.`}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={showTable}
          aria-controls={tableId}
          onClick={() => setShowTable((current) => !current)}
          className="min-h-11 shrink-0 rounded-xl border border-control px-4 text-sm font-semibold hover:border-ink"
        >
          {showTable ? "Ocultar tabla" : "Ver tabla"}
        </button>
      </div>

      <div
        role="img"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="mt-4 h-72 w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          {chartType === "bar" ? (
            <BarChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
              {axes}
              {series.map((item, index) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={colors[index % colors.length]}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive="auto"
                  animationDuration={240}
                />
              ))}
            </BarChart>
          ) : chartType === "line" ? (
            <LineChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
              {axes}
              {series.map((item, index) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={colors[index % colors.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  connectNulls
                  isAnimationActive="auto"
                  animationDuration={240}
                />
              ))}
            </LineChart>
          ) : (
            <AreaChart data={rows} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
              {axes}
              {series.map((item, index) => (
                <Area
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={colors[index % colors.length]}
                  fill={colors[index % colors.length]}
                  fillOpacity={0.16}
                  strokeWidth={2.5}
                  connectNulls
                  isAnimationActive="auto"
                  animationDuration={240}
                />
              ))}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>

      <div id={tableId} hidden={!showTable} className="artifact-scroll mt-4 rounded-xl border border-line">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <caption className="sr-only">{artifact.title}: datos equivalentes al gráfico</caption>
          <thead className="bg-canvas">
            <tr>
              <th scope="col" className="min-w-0 break-words border-b border-line px-3 py-2 text-left [overflow-wrap:anywhere]">{artifact.data.xLabel ?? "Categoría"}</th>
              {series.map((item) => (
                <th key={item.key} scope="col" className="min-w-0 break-words border-b border-line px-3 py-2 text-right [overflow-wrap:anywhere]">{item.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-line/70 last:border-0">
                <th scope="row" className="min-w-0 break-words px-3 py-2 text-left font-medium [overflow-wrap:anywhere]">{row.x}</th>
                {series.map((item) => (
                  <td key={item.key} className="tabular min-w-0 break-words px-3 py-2 text-right [overflow-wrap:anywhere]">
                    {typeof row[item.key] === "number" ? new Intl.NumberFormat("es-AR").format(row[item.key] as number) : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
