"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/client/api";
import type { AdminStats } from "@/lib/types";

const groups = ["users", "profiles", "conversations", "messages", "scope"];

function Metric({ label, value }: { label: string; value: unknown }) {
  return <div className="rounded-2xl border border-line bg-paper p-4"><p className="text-sm text-muted">{label}</p><p className="tabular mt-1 text-3xl font-bold">{String(value ?? 0)}</p></div>;
}

export function AdminStatsView() {
  const [group, setGroup] = useState("users");
  const [days, setDays] = useState("30");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(nextGroup = group) {
    setPending(true); setError(null);
    try {
      const result = await apiRequest<{ stats: AdminStats }>(`/api/admin/stats/${nextGroup}?days=${days}`);
      setStats(result.stats); setGroup(nextGroup);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudieron cargar las estadísticas."); }
    finally { setPending(false); }
  }

  const real = stats?.real as Record<string, unknown> | undefined;
  const test = stats?.test as Record<string, unknown> | undefined;
  const categories = (stats?.categories ?? {}) as Record<string, number>;

  return <div>
    <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Datos agregados</p><h1 className="mt-2 font-display text-5xl font-bold">Estadísticas</h1><p className="mt-3 text-muted">Sin texto privado de conversaciones. Real y test se muestran separados.</p>
    <div className="mt-6 flex flex-wrap items-center gap-2">{groups.map((item) => <button key={item} type="button" onClick={() => void load(item)} className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${group === item ? "border-ink bg-ink text-paper" : "border-control bg-paper"}`}>{item}</button>)}<input type="number" min="1" max="365" value={days} onChange={(event) => setDays(event.target.value)} className="min-h-11 w-24 rounded-xl border border-control bg-paper px-3" aria-label="Días" /><button type="button" onClick={() => void load()} disabled={pending} className="min-h-11 rounded-xl bg-signal px-4 font-bold text-white disabled:opacity-60">Actualizar</button></div>
    {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
    {pending ? <p role="status" className="mt-6 text-muted">Cargando…</p> : null}
    {stats ? <div className="mt-6 space-y-4">
      {group === "users" ? <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">{["totalUsers", "activeUsers", "inactiveUsers", "adminUsers", "regularUsers", "newUsersInPeriod", "usersWithActivityInPeriod", "neverLoggedIn"].map((key) => <Metric key={key} label={key} value={stats[key]} />)}</div> : null}
      {group === "profiles" ? <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">{["totalPersonalProfiles", "onboardingCompleted", "onboardingIncomplete", "ftpMeasured", "ftpEstimated", "ftpUnknown"].map((key) => <Metric key={key} label={key} value={stats[key]} />)}</div> : null}
      {(group === "conversations" || group === "messages") ? <div className="grid gap-4 lg:grid-cols-2">{[["Real", real], ["Test", test]].map(([label, values]) => <section key={String(label)} className="rounded-2xl border border-line bg-paper p-5"><h2 className="font-display text-3xl font-bold">{String(label)}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{Object.entries(values ?? {}).map(([key, value]) => <Metric key={key} label={key} value={value} />)}</div></section>)}</div> : null}
      {group === "scope" ? <><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{["totalScopedMessages", "inScope", "outOfScope", "outOfScopeRate"].map((key) => <Metric key={key} label={key} value={stats[key]} />)}</div><div className="rounded-2xl border border-line bg-paper p-5"><h2 className="font-bold">Categorías</h2><ul className="mt-3 space-y-2">{Object.entries(categories).map(([key, value]) => <li key={key} className="flex justify-between"><span>{key}</span><strong>{value}</strong></li>)}</ul></div></> : null}
    </div> : null}
  </div>;
}
