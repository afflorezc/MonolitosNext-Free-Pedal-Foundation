"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiRequest } from "@/lib/client/api";
import type { AdminStats } from "@/lib/types";

const groups = [
  { key: "users", label: "Usuarios" },
  { key: "profiles", label: "Perfiles" },
  { key: "conversations", label: "Conversaciones" },
  { key: "messages", label: "Mensajes" },
  { key: "scope", label: "Alcance" },
] as const;

type GroupKey = (typeof groups)[number]["key"];

const CHART_COLORS = ["#17352B", "#C94524", "#4F8296", "#8C5A16", "#2F6B4F", "#A9341D"];

const LEVEL_LABELS: Record<string, string> = {
  principiante: "Principiante",
  intermedio: "Intermedio",
  avanzado: "Avanzado",
  experto: "Experto",
};

const CATEGORY_LABELS: Record<string, string> = {
  entrenamiento: "Entrenamiento",
  nutricion: "Nutrición",
  terminologia: "Terminología",
  rutina: "Rutina",
  recuperacion: "Recuperación",
  equipamiento: "Equipamiento",
  seguridad: "Seguridad",
  fuera_de_alcance: "Fuera de Alcance",
};

const USER_METRICS: Array<[string, string]> = [
  ["totalUsers", "Total de Usuarios"],
  ["activeUsers", "Usuarios Activos"],
  ["inactiveUsers", "Usuarios Inactivos"],
  ["adminUsers", "Administradores"],
  ["regularUsers", "Usuarios Regulares"],
  ["newUsersInPeriod", "Nuevos Usuarios en el Período"],
  ["usersWithActivityInPeriod", "Usuarios con Actividad en el Período"],
  ["neverLoggedIn", "Usuarios sin Inicio de Sesión"],
];

const PROFILE_METRICS: Array<[string, string]> = [
  ["totalPersonalProfiles", "Total de Perfiles Personales"],
  ["onboardingCompleted", "Onboarding Completado"],
  ["onboardingIncomplete", "Onboarding Incompleto"],
  ["ftpMeasured", "FTP Medido"],
  ["ftpEstimated", "FTP Estimado"],
  ["ftpUnknown", "FTP Desconocido"],
];

const CONVERSATION_METRICS: Array<[string, string]> = [
  ["total", "Total de Conversaciones"],
  ["active", "Conversaciones Activas"],
  ["archived", "Conversaciones Archivadas"],
  ["createdInPeriod", "Creadas en el Período"],
  ["averageMessages", "Promedio de Mensajes"],
];

const MESSAGE_METRICS: Array<[string, string]> = [
  ["total", "Total de Mensajes"],
  ["user", "Mensajes del Usuario"],
  ["assistant", "Mensajes del Asistente"],
  ["inPeriod", "Mensajes en el Período"],
];

const SCOPE_METRICS: Array<[string, string]> = [
  ["totalScopedMessages", "Total de Mensajes Clasificados"],
  ["inScope", "Mensajes en Alcance"],
  ["outOfScope", "Mensajes Fuera de Alcance"],
  ["outOfScopeRate", "Tasa Fuera de Alcance"],
];

function toNumber(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-AR").format(value);
}

function formatMetric(key: string, value: unknown): string {
  const number = toNumber(value);
  if (key === "outOfScopeRate") return `${(number * 100).toFixed(1)}%`;
  if (key === "averageMessages") return number.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  return formatNumber(number);
}

function Metric({ label, value, formatKey }: { label: string; value: unknown; formatKey: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-paper p-4 shadow-[0_8px_24px_rgb(23_53_43/0.05)] transition-colors hover:border-signal/50">
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-signal/75" />
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
      <p className="tabular mt-2 text-3xl font-bold text-ink">{formatMetric(formatKey, value)}</p>
    </div>
  );
}

interface PieDatum {
  name: string;
  value: number;
  color: string;
}

function PieCard({ title, data }: { title: string; data: PieDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const summary = data.map((item) => `${item.name}: ${formatNumber(item.value)}`).join(", ");

  return (
    <section className="rounded-2xl border border-line bg-paper p-5 shadow-[0_8px_24px_rgb(23_53_43/0.05)]">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {total > 0 ? (
        <div className="mt-3 h-64" role="img" aria-label={`${title}. ${summary}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={84} paddingAngle={2} stroke="#FCFDF9" strokeWidth={2}>
                {data.map((item) => <Cell key={item.name} fill={item.color} />)}
              </Pie>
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
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-6 text-sm text-muted">Sin datos para el período.</p>
      )}
    </section>
  );
}

interface BarSeries {
  key: string;
  label: string;
  color: string;
}

type BarDatum = { name: string } & Record<string, string | number>;

function BarCard({ title, data, series }: { title: string; data: BarDatum[]; series: BarSeries[] }) {
  const hasData = data.some((row) => series.some((item) => toNumber(row[item.key]) > 0));

  return (
    <section className="rounded-2xl border border-line bg-paper p-5 shadow-[0_8px_24px_rgb(23_53_43/0.05)]">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {hasData ? (
        <div className="mt-3 h-72" role="img" aria-label={title}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid stroke="#CBD5C8" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: "#52665D", fontSize: 11 }} interval={0} height={54} />
              <YAxis allowDecimals={false} tick={{ fill: "#52665D", fontSize: 12 }} width={38} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FCFDF9",
                  border: "1px solid #CBD5C8",
                  borderRadius: 12,
                  color: "#17352B",
                  fontSize: 12,
                }}
              />
              {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12, color: "#52665D" }} /> : null}
              {series.map((item) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  fill={item.color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive="auto"
                  animationDuration={240}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-6 text-sm text-muted">Sin datos para el período.</p>
      )}
    </section>
  );
}

function metricGrid(
  metrics: Array<[string, string]>,
  stats: AdminStats,
  source?: Record<string, unknown>,
  gridClass = "sm:grid-cols-2 lg:grid-cols-4",
) {
  return (
    <div className={`grid gap-3 ${gridClass}`}>
      {metrics.map(([key, label]) => {
        const value = source ? source[key] : (stats as Record<string, unknown>)[key];
        return <Metric key={key} label={label} value={value} formatKey={key} />;
      })}
    </div>
  );
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

export function AdminStatsView() {
  const [group, setGroup] = useState<GroupKey>("users");
  const [days, setDays] = useState("30");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(nextGroup: GroupKey = group) {
    setPending(true);
    setError(null);
    try {
      const safeDays = Math.min(365, Math.max(1, Number(days) || 30));
      const result = await apiRequest<{ stats: AdminStats }>(`/api/admin/stats/${nextGroup}?days=${safeDays}`);
      setStats(result.stats);
      setGroup(nextGroup);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudieron cargar las estadísticas.");
    } finally {
      setPending(false);
    }
  }

  const real = record(stats?.real);
  const test = record(stats?.test);
  const levels = record(stats?.levels);
  const categories = record(stats?.categories);
  const totalUsers = toNumber(stats?.totalUsers);
  const neverLoggedIn = toNumber(stats?.neverLoggedIn);
  const usersWithActivity = toNumber(stats?.usersWithActivityInPeriod);

  const roleData: PieDatum[] = [
    { name: "Administradores", value: toNumber(stats?.adminUsers), color: CHART_COLORS[1] },
    { name: "Usuarios Regulares", value: toNumber(stats?.regularUsers), color: CHART_COLORS[0] },
  ];
  const stateData: PieDatum[] = [
    { name: "Activos", value: toNumber(stats?.activeUsers), color: CHART_COLORS[4] },
    { name: "Inactivos", value: toNumber(stats?.inactiveUsers), color: CHART_COLORS[5] },
  ];
  const loginData: PieDatum[] = [
    { name: "Con Inicio de Sesión", value: Math.max(0, totalUsers - neverLoggedIn), color: CHART_COLORS[0] },
    { name: "Sin Inicio de Sesión", value: neverLoggedIn, color: CHART_COLORS[1] },
  ];
  const activityData: PieDatum[] = [
    { name: "Con Actividad", value: usersWithActivity, color: CHART_COLORS[2] },
    { name: "Sin Actividad", value: Math.max(0, totalUsers - usersWithActivity), color: CHART_COLORS[3] },
  ];

  const levelData: BarDatum[] = Object.entries(LEVEL_LABELS).map(([key, label]) => ({
    name: label,
    Perfiles: toNumber(levels[key]),
  }));

  const conversationRows: BarDatum[] = [
    { name: "Total", Real: toNumber(real.total), Prueba: toNumber(test.total) },
    { name: "Activas", Real: toNumber(real.active), Prueba: toNumber(test.active) },
    { name: "Archivadas", Real: toNumber(real.archived), Prueba: toNumber(test.archived) },
    { name: "Nuevas", Real: toNumber(real.createdInPeriod), Prueba: toNumber(test.createdInPeriod) },
  ];

  const messageRows: BarDatum[] = [
    { name: "Total", Real: toNumber(real.total), Prueba: toNumber(test.total) },
    { name: "En Período", Real: toNumber(real.inPeriod), Prueba: toNumber(test.inPeriod) },
  ];

  const categoryData: BarDatum[] = Object.entries(categories)
    .map(([key, value]) => ({ name: CATEGORY_LABELS[key] ?? key, Mensajes: toNumber(value) }))
    .sort((a, b) => toNumber(b.Mensajes) - toNumber(a.Mensajes));

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Datos agregados</p>
      <h1 className="mt-2 font-display text-5xl font-bold">Estadísticas</h1>
      <p className="mt-3 text-muted">Sin texto privado de conversaciones. Real y prueba se muestran separados.</p>

      <div className="mt-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-2">
          {groups.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => void load(item.key)}
              className={`min-h-11 rounded-xl border px-4 text-sm font-bold transition-colors ${
                group === item.key
                  ? "border-ink bg-ink text-paper"
                  : "border-control bg-paper hover:border-signal hover:text-signal"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-muted">Calcular para los últimos</span>
          <input
            type="number"
            min="1"
            max="365"
            value={days}
            onChange={(event) => setDays(event.target.value)}
            className="min-h-11 w-24 rounded-xl border border-control bg-paper px-3"
            aria-label="Días"
          />
          <span className="text-sm font-semibold text-muted">días</span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={pending}
            className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white transition-colors hover:bg-ink disabled:opacity-60"
          >
            Obtener
          </button>
        </div>
      </div>

      {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      {pending ? <p role="status" className="mt-6 text-muted">Cargando…</p> : null}

      {stats ? (
        <div className="mt-6 space-y-5">
          {group === "users" ? (
            <>
              {metricGrid(USER_METRICS, stats)}
              <div className="grid gap-4 lg:grid-cols-2">
                <PieCard title="Usuarios por Rol" data={roleData} />
                <PieCard title="Usuarios por Estado" data={stateData} />
                <PieCard title="Inicio de Sesión" data={loginData} />
                <PieCard title="Actividad en el Período" data={activityData} />
              </div>
            </>
          ) : null}

          {group === "profiles" ? (
            <>
              {metricGrid(PROFILE_METRICS, stats)}
              <div className="grid gap-4 lg:grid-cols-2">
                <PieCard title="Estado del Onboarding" data={[
                  { name: "Completado", value: toNumber(stats.onboardingCompleted), color: CHART_COLORS[4] },
                  { name: "Incompleto", value: toNumber(stats.onboardingIncomplete), color: CHART_COLORS[1] },
                ]} />
                <PieCard title="Estado del FTP" data={[
                  { name: "Medido", value: toNumber(stats.ftpMeasured), color: CHART_COLORS[0] },
                  { name: "Estimado", value: toNumber(stats.ftpEstimated), color: CHART_COLORS[2] },
                  { name: "Desconocido", value: toNumber(stats.ftpUnknown), color: CHART_COLORS[3] },
                ]} />
                <div className="lg:col-span-2">
                  <BarCard title="Perfiles por Nivel" data={levelData} series={[{ key: "Perfiles", label: "Perfiles", color: CHART_COLORS[1] }]} />
                </div>
              </div>
            </>
          ) : null}

          {(group === "conversations" || group === "messages") ? (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-line bg-paper p-5 shadow-[0_8px_24px_rgb(23_53_43/0.05)]">
                  <h2 className="font-display text-3xl font-bold">Reales</h2>
                  <div className="mt-4">{metricGrid(
                    group === "conversations" ? CONVERSATION_METRICS : MESSAGE_METRICS,
                    stats,
                    real,
                    group === "conversations" ? "sm:grid-cols-2 lg:grid-cols-3" : undefined,
                  )}</div>
                </section>
                <section className="rounded-2xl border border-line bg-paper p-5 shadow-[0_8px_24px_rgb(23_53_43/0.05)]">
                  <h2 className="font-display text-3xl font-bold">De Prueba</h2>
                  <div className="mt-4">{metricGrid(
                    group === "conversations" ? CONVERSATION_METRICS : MESSAGE_METRICS,
                    stats,
                    test,
                    group === "conversations" ? "sm:grid-cols-2 lg:grid-cols-3" : undefined,
                  )}</div>
                </section>
              </div>

              {group === "conversations" ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <BarCard
                    title="Comparativa Real vs Prueba"
                    data={conversationRows}
                    series={[
                      { key: "Real", label: "Reales", color: CHART_COLORS[0] },
                      { key: "Prueba", label: "De Prueba", color: CHART_COLORS[1] },
                    ]}
                  />
                  <div className="grid gap-4">
                    <PieCard title="Conversaciones Reales por Estado" data={[
                      { name: "Activas", value: toNumber(real.active), color: CHART_COLORS[4] },
                      { name: "Archivadas", value: toNumber(real.archived), color: CHART_COLORS[5] },
                    ]} />
                    <PieCard title="Conversaciones de Prueba por Estado" data={[
                      { name: "Activas", value: toNumber(test.active), color: CHART_COLORS[2] },
                      { name: "Archivadas", value: toNumber(test.archived), color: CHART_COLORS[3] },
                    ]} />
                  </div>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <BarCard
                    title="Comparativa Real vs Prueba"
                    data={messageRows}
                    series={[
                      { key: "Real", label: "Reales", color: CHART_COLORS[0] },
                      { key: "Prueba", label: "De Prueba", color: CHART_COLORS[1] },
                    ]}
                  />
                  <div className="grid gap-4">
                    <PieCard title="Mensajes Reales por Autor" data={[
                      { name: "Usuario", value: toNumber(real.user), color: CHART_COLORS[2] },
                      { name: "Asistente", value: toNumber(real.assistant), color: CHART_COLORS[0] },
                    ]} />
                    <PieCard title="Mensajes de Prueba por Autor" data={[
                      { name: "Usuario", value: toNumber(test.user), color: CHART_COLORS[3] },
                      { name: "Asistente", value: toNumber(test.assistant), color: CHART_COLORS[1] },
                    ]} />
                  </div>
                </div>
              )}
            </>
          ) : null}

          {group === "scope" ? (
            <>
              {metricGrid(SCOPE_METRICS, stats)}
              <div className="grid gap-4 lg:grid-cols-2">
                <PieCard title="Mensajes por Alcance" data={[
                  { name: "En Alcance", value: toNumber(stats.inScope), color: CHART_COLORS[4] },
                  { name: "Fuera de Alcance", value: toNumber(stats.outOfScope), color: CHART_COLORS[1] },
                ]} />
                <BarCard
                  title="Mensajes por Categoría"
                  data={categoryData}
                  series={[{ key: "Mensajes", label: "Mensajes", color: CHART_COLORS[2] }]}
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
