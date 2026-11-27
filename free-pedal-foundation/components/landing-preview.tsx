import { CalendarIcon, ToolsIcon } from "@/components/icons";

const load = [38, 0, 64, 0, 92, 0, 30];
const days = ["L", "M", "X", "J", "V", "S", "D"];

export function LandingPreview() {
  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-paper shadow-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Ejemplo sintético</p>
          <h3 className="mt-1 font-display text-3xl font-bold">Tu semana, en una vista</h3>
        </div>
        <ToolsIcon className="h-6 w-6 text-muted" />
      </div>
      <div className="grid gap-5 p-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["FTP", "250 W"],
              ["TSS", "96"],
              ["Sesiones", "3"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-canvas/60 p-3">
                <p className="text-xs text-muted">{label}</p>
                <p className="tabular mt-1 text-xl font-bold">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex h-40 items-end gap-2 rounded-xl border border-line bg-canvas/40 p-3" aria-label="Ejemplo sintético de carga semanal">
            {load.map((value, index) => (
              <div key={days[index]} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="flex h-full w-full items-end">
                  <div className={`w-full rounded-t-md ${value > 0 ? "bg-signal" : "bg-line"}`} style={{ height: `${Math.max(value, 5)}%` }} />
                </div>
                <span className="text-[11px] font-semibold text-muted">{days[index]}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Distribución de carga de una semana de ejemplo.</p>
        </div>
        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-signal" />
            <p className="text-sm font-bold">Plan semanal</p>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="rounded-lg bg-sky/30 p-2.5"><strong>Mar</strong> · Resistencia · 60 min</li>
            <li className="rounded-lg bg-canvas p-2.5"><strong>Mié</strong> · Descanso</li>
            <li className="rounded-lg bg-signal/10 p-2.5"><strong>Vie</strong> · Umbral · 45 min</li>
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-muted">Los datos son ilustrativos; no representan resultados reales.</p>
        </div>
      </div>
    </div>
  );
}
