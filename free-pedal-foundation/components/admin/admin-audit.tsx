"use client";

import { useState } from "react";
import { apiRequest } from "@/lib/client/api";
import type { AdminAuditLog } from "@/lib/types";

const statusStyles = {
  pending: "border-warning/40 bg-warning/10 text-warning",
  completed: "border-success/40 bg-success/10 text-success",
  failed: "border-danger/40 bg-danger/10 text-danger",
};

export function AdminAudit({ initialLogs }: { initialLogs: AdminAuditLog[] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [action, setAction] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function filter() {
    setError(null);
    try {
      const result = await apiRequest<{ logs: AdminAuditLog[] }>(`/api/admin/audit-log?action=${encodeURIComponent(action)}`);
      setLogs(result.logs);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo cargar la auditoría.");
    }
  }

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Trazabilidad</p>
      <h1 className="mt-2 font-display text-5xl font-bold">Auditoría</h1>
      <p className="mt-3 max-w-2xl text-muted">Los intentos pending deben conciliarse; failed conserva el error del proveedor o de la operación.</p>
      <div className="mt-6 flex gap-2">
        <input value={action} onChange={(event) => setAction(event.target.value)} placeholder="Filtrar acción" className="min-h-12 min-w-0 flex-1 rounded-xl border border-control bg-paper px-4" />
        <button type="button" onClick={() => void filter()} className="min-h-12 rounded-xl bg-signal px-4 font-bold text-white">Filtrar</button>
      </div>
      {error ? <p role="alert" className="mt-4 text-signal">{error}</p> : null}
      <ul className="mt-6 space-y-3">
        {logs.map((log) => (
          <li key={log.id} className="rounded-2xl border border-line bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="font-bold">{log.action}</p>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusStyles[log.status]}`}>{log.status}</span>
              </div>
              <p className="text-xs text-muted">{new Date(log.createdAt).toLocaleString("es-AR")}</p>
            </div>
            <p className="mt-2 text-sm text-muted">{log.adminEmail ?? "Admin eliminado"} · {log.targetType ?? "—"} · {log.targetId ?? "—"}</p>
            {log.errorMessage ? <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{log.errorCode ?? "ERROR"}: {log.errorMessage}</p> : null}
            <pre className="artifact-scroll mt-3 rounded-xl bg-canvas p-3 text-xs">{JSON.stringify(log.details, null, 2)}</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
