"use client";

import { useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/client/api";
import { CloseIcon } from "@/components/icons";
import type { AdminAuditLog } from "@/lib/types";

const STATUS_LABELS: Record<AdminAuditLog["status"], string> = {
  pending: "Pendiente",
  completed: "Completado",
  failed: "Fallido",
};

const statusStyles = {
  pending: "border-warning/40 bg-warning/10 text-warning",
  completed: "border-success/40 bg-success/10 text-success",
  failed: "border-danger/40 bg-danger/10 text-danger",
};

const TARGET_TYPE_OPTIONS = [
  { value: "", label: "Todos los Tipos" },
  { value: "user", label: "Usuario" },
  { value: "test_profile", label: "Perfil de Prueba" },
  { value: "assistant_settings", label: "Configuración del Asistente" },
];

const ACTION_OPTIONS = [
  { value: "", label: "Todas las Acciones", target: null },
  { value: "user.updated", label: "Usuario Actualizado", target: "user" },
  { value: "user.password_reset", label: "Contraseña Restablecida", target: "user" },
  { value: "test_profile.created", label: "Perfil de Prueba Creado", target: "test_profile" },
  { value: "test_profile.updated", label: "Perfil de Prueba Actualizado", target: "test_profile" },
  { value: "test_profile.duplicated", label: "Perfil de Prueba Duplicado", target: "test_profile" },
  { value: "test_profile.imported", label: "Perfiles de Prueba Importados", target: "test_profile" },
  { value: "test_profile.deleted", label: "Perfil de Prueba Eliminado", target: "test_profile" },
  { value: "assistant_settings.updated", label: "Configuración del Asistente Actualizada", target: "assistant_settings" },
];

const FIELD_LABELS: Record<string, string> = {
  label: "Nombre",
  level: "Nivel",
  levelSource: "Fuente del Nivel",
  levelConfidence: "Confianza del Nivel",
  ftpStatus: "Estado del FTP",
  ftpWatts: "FTP Medido (W)",
  ftpEstimatedWatts: "FTP Estimado (W)",
  ftpEstimatedMinWatts: "FTP Estimado Mínimo (W)",
  ftpEstimatedMaxWatts: "FTP Estimado Máximo (W)",
  ftpConfidence: "Confianza del FTP",
  weightKg: "Peso (kg)",
  modality: "Modalidad",
  goal: "Objetivo",
  availableDays: "Días Disponibles",
  weeklyHours: "Horas Semanales",
  weeklyRides: "Salidas Semanales",
  avgRideMinutes: "Minutos por Salida",
  trainingBasis: "Base de Entrenamiento",
  experienceMonths: "Meses de Experiencia",
  onboardingCompleted: "Onboarding Completado",
  limitations: "Limitaciones",
  equipment: "Equipo",
  preferences: "Preferencias",
  units: "Unidades",
  isDefault: "Predeterminado",
  role: "Rol",
  isActive: "Activo",
  provider: "Proveedor",
  model: "Modelo",
  temperature: "Temperatura",
  numPredict: "Máximo de Tokens",
  numCtx: "Contexto",
  systemPrompt: "Prompt del Sistema",
  scopePrompt: "Prompt de Alcance",
  summaryPrompt: "Prompt de Resumen",
  scopeCheck: "Control de Alcance",
  enabled: "Habilitado",
  passwordReset: "Restablecimiento de Contraseña",
  phase: "Fase",
  wasDefault: "Era Predeterminado",
  sourceId: "ID de Origen",
  sourceLabel: "Nombre de Origen",
  newLabel: "Nombre Nuevo",
  count: "Cantidad",
  labels: "Nombres",
  changes: "Cambios",
  from: "Anterior",
  to: "Nuevo",
  has_power_meter: "Potenciómetro",
  has_heart_rate_monitor: "Pulsómetro",
  has_smart_trainer: "Rodillo Inteligente",
  has_bike_computer: "Ciclocomputador",
  bike_type: "Tipo de Bicicleta",
  trainer_type: "Tipo de Rodillo",
  other: "Otros",
  preferred_days: "Días Preferidos",
  indoor_outdoor: "Interior o Exterior",
  preferred_time: "Horario Preferido",
  coaching_style: "Estilo de Entrenamiento",
  language: "Idioma",
};

const VALUE_LABELS: Record<string, string> = {
  USER: "Usuario",
  ADMIN: "Administrador",
  personal: "Personal",
  test: "Prueba",
  measured: "Medido",
  estimated: "Estimado",
  unknown: "Desconocido",
  low: "Baja",
  medium: "Media",
  high: "Alta",
  derived: "Derivado",
  self_reported: "Autodeclarado",
  admin: "Administrador",
  power: "Potencia",
  heart_rate: "Frecuencia Cardíaca",
  rpe: "RPE",
  ruta: "Ruta",
  mtb: "MTB",
  gravel: "Gravel",
  indoor: "Indoor",
  fondo: "Fondo",
  resistencia: "Resistencia",
  potencia: "Potencia",
  velocidad: "Velocidad",
  general: "General",
  salud: "Salud",
  principiante: "Principiante",
  intermedio: "Intermedio",
  avanzado: "Avanzado",
  experto: "Experto",
  ollama: "Ollama",
  deepseek: "DeepSeek",
  openai: "OpenCode / OpenAI-compatible",
  pending: "Pendiente",
  completed: "Completado",
  failed: "Fallido",
};

function humanizeKey(key: string): string {
  const mapped = FIELD_LABELS[key];
  if (mapped) return mapped;
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function actionLabel(action: string): string {
  return ACTION_OPTIONS.find((item) => item.value === action)?.label ?? humanizeKey(action.replace(/\./g, " "));
}

function targetLabel(targetType: string | null): string {
  if (!targetType) return "—";
  return TARGET_TYPE_OPTIONS.find((item) => item.value === targetType)?.label ?? humanizeKey(targetType);
}

function formatPrimitive(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return new Intl.NumberFormat("es-AR").format(value);
  if (typeof value === "string") {
    return value.length <= 30 ? VALUE_LABELS[value] ?? value : value;
  }
  if (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number")) {
    return value.map((item) => (typeof item === "number" ? new Intl.NumberFormat("es-AR").format(item) : formatPrimitive(item))).join(", ");
  }
  return JSON.stringify(value, null, 2);
}

function isLongText(value: string): boolean {
  return value.length > 160 || value.split("\n").length > 3;
}

function NestedValueTable({
  values,
  onExpand,
  full,
}: {
  values: Record<string, unknown>;
  onExpand: () => void;
  full: boolean;
}) {
  return (
    <div className="artifact-scroll overflow-hidden rounded-lg border border-line">
      <table className="w-full min-w-[420px] border-collapse text-sm">
        <thead className="bg-canvas">
          <tr>
            <th scope="col" className="border-b border-line px-3 py-2 text-left font-bold">Parámetro</th>
            <th scope="col" className="border-b border-line px-3 py-2 text-left font-bold">Valor</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(values).map(([key, value]) => (
            <tr key={key} className="border-b border-line/70 align-top last:border-0">
              <th scope="row" className="w-44 px-3 py-2 text-left font-semibold">{humanizeKey(key)}</th>
              <td className="px-3 py-2"><ChangeValue value={value} onExpand={onExpand} full={full} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditValue({ value, onExpand, full }: { value: unknown; onExpand: () => void; full: boolean }) {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return <NestedValueTable values={value as Record<string, unknown>} onExpand={onExpand} full={full} />;
  }

  const text = formatPrimitive(value);
  if (full || !isLongText(text)) {
    return <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{text}</span>;
  }

  return (
    <div>
      <p className="line-clamp-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{text}</p>
      <button type="button" onClick={onExpand} className="mt-1 text-sm font-bold text-signal underline underline-offset-4">
        Ver más
      </button>
    </div>
  );
}

function ChangeValue({ value, onExpand, full }: { value: unknown; onExpand: () => void; full: boolean }) {
  if (value !== null && typeof value === "object" && !Array.isArray(value) && "from" in value && "to" in value) {
    const change = value as { from: unknown; to: unknown };
    return (
      <div className="space-y-2">
        <p><span className="font-bold text-muted">Anterior:</span> <AuditValue value={change.from} onExpand={onExpand} full={full} /></p>
        <p><span className="font-bold text-muted">Nuevo:</span> <AuditValue value={change.to} onExpand={onExpand} full={full} /></p>
      </div>
    );
  }
  return <AuditValue value={value} onExpand={onExpand} full={full} />;
}

function AuditDetailsTable({
  details,
  onExpand,
  full = false,
}: {
  details: Record<string, unknown>;
  onExpand: () => void;
  full?: boolean;
}) {
  const entries = Object.entries(details);
  if (entries.length === 0) return <p className="text-sm text-muted">Sin detalles registrados.</p>;

  return (
    <div className="artifact-scroll overflow-hidden rounded-xl border border-line">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead className="bg-canvas">
          <tr>
            <th scope="col" className="border-b border-line px-3 py-2 text-left font-bold">Parámetro</th>
            <th scope="col" className="border-b border-line px-3 py-2 text-left font-bold">Valor</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} className="border-b border-line/70 align-top last:border-0">
              <th scope="row" className="w-48 px-3 py-2 text-left font-semibold">{humanizeKey(key)}</th>
              <td className="px-3 py-2"><AuditValue value={value} onExpand={onExpand} full={full} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminAudit({ initialLogs }: { initialLogs: AdminAuditLog[] }) {
  const [logs, setLogs] = useState(initialLogs);
  const [targetType, setTargetType] = useState("");
  const [action, setAction] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [detailLog, setDetailLog] = useState<AdminAuditLog | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const availableActions = ACTION_OPTIONS.filter((item) => item.value === "" || !targetType || item.target === targetType);

  useEffect(() => {
    if (!detailOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [detailOpen]);

  async function filter() {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (targetType) params.set("targetType", targetType);
      if (action) params.set("action", action);
      const result = await apiRequest<{ logs: AdminAuditLog[] }>(`/api/admin/audit-log?${params.toString()}`);
      setLogs(result.logs);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo cargar la auditoría.");
    }
  }

  function openDetails(log: AdminAuditLog) {
    setDetailLog(log);
    setDetailOpen(true);
    dialogRef.current?.showModal();
  }

  function closeDetails() {
    setDetailOpen(false);
    dialogRef.current?.close();
  }

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Trazabilidad</p>
      <h1 className="mt-2 font-display text-5xl font-bold">Auditoría</h1>
      <p className="mt-3 max-w-2xl text-muted">Los intentos pendientes deben conciliarse; los fallidos conservan el error del proveedor o de la operación.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="audit-target-type" className="mb-2 block text-sm font-bold">Tipo de Objetivo</label>
          <select
            id="audit-target-type"
            value={targetType}
            onChange={(event) => {
              setTargetType(event.target.value);
              setAction("");
            }}
            className="min-h-12 w-full rounded-xl border border-control bg-paper px-4"
          >
            {TARGET_TYPE_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="audit-action" className="mb-2 block text-sm font-bold">Acción</label>
          <select
            id="audit-action"
            value={action}
            onChange={(event) => setAction(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-control bg-paper px-4"
          >
            {availableActions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void filter()}
          className="min-h-12 rounded-xl border border-control bg-paper px-4 font-semibold text-ink transition-colors hover:border-signal hover:text-signal"
        >
          Filtrar
        </button>
      </div>

      {error ? <p role="alert" className="mt-4 text-signal">{error}</p> : null}

      <ul className="mt-6 space-y-3">
        {logs.map((log) => (
          <li key={log.id} className="rounded-2xl border border-line bg-paper p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{actionLabel(log.action)}</p>
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusStyles[log.status]}`}>
                  {STATUS_LABELS[log.status]}
                </span>
              </div>
              <p className="text-xs text-muted">{new Date(log.createdAt).toLocaleString("es-AR")}</p>
            </div>
            <p className="mt-2 text-sm text-muted">
              {log.adminEmail ?? "Admin eliminado"} · {targetLabel(log.targetType)} · {log.targetId ?? "—"}
            </p>
            {log.errorMessage ? <p role="alert" className="mt-3 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{log.errorCode ?? "ERROR"}: {log.errorMessage}</p> : null}
            <div className="mt-3">
              <AuditDetailsTable details={log.details} onExpand={() => openDetails(log)} />
            </div>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-labelledby="audit-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl border border-line bg-paper p-0 text-ink shadow-overlay backdrop:bg-ink/60"
        onClose={() => setDetailOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDetails();
        }}
      >
        <div className="max-h-[90dvh] overflow-y-auto p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Auditoría</p>
              <h2 id="audit-dialog-title" className="mt-1 font-display text-3xl font-bold">Detalle del Registro</h2>
            </div>
            <button type="button" onClick={closeDetails} aria-label="Cerrar" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-control transition-colors hover:border-ink">
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          {detailLog ? (
            <>
              <div className="mt-4 grid gap-2 rounded-xl border border-line bg-canvas/60 p-4 text-sm sm:grid-cols-2">
                <p><span className="font-bold">Acción:</span> {actionLabel(detailLog.action)}</p>
                <p><span className="font-bold">Estado:</span> {STATUS_LABELS[detailLog.status]}</p>
                <p><span className="font-bold">Tipo de Objetivo:</span> {targetLabel(detailLog.targetType)}</p>
                <p><span className="font-bold">ID del Objetivo:</span> {detailLog.targetId ?? "—"}</p>
                <p><span className="font-bold">Administrador:</span> {detailLog.adminEmail ?? "Admin eliminado"}</p>
                <p><span className="font-bold">Fecha:</span> {new Date(detailLog.createdAt).toLocaleString("es-AR")}</p>
              </div>
              {detailLog.errorMessage ? <p role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{detailLog.errorCode ?? "ERROR"}: {detailLog.errorMessage}</p> : null}
              <div className="mt-5">
                <AuditDetailsTable details={detailLog.details} onExpand={() => undefined} full />
              </div>
            </>
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
