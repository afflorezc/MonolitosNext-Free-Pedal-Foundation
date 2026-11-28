import { CalendarIcon, ToolsIcon } from "@/components/icons";

const load = [38, 0, 64, 0, 92, 0, 30];
const days = ["L", "M", "X", "J", "V", "S", "D"];

export function LandingPreview() {
  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-paper shadow-panel transition-all hover:shadow-overlay/40">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 bg-canvas/30">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Vista de ejemplo</p>
          <h3 className="mt-0.5 font-display text-3xl font-bold">Tu semana, en una vista</h3>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-paper text-signal">
          <ToolsIcon className="h-5 w-5" />
        </div>
      </div>
      <div className="grid gap-5 p-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["FTP", "250 W"],
              ["TSS", "96"],
              ["Sesiones", "3"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-line bg-canvas/60 p-3 transition-colors hover:border-ink/30 hover:bg-canvas/90">
                <p className="text-xs font-medium text-muted">{label}</p>
                <p className="tabular mt-1 text-xl font-bold text-ink">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 flex h-40 items-end gap-2 rounded-xl border border-line bg-canvas/40 p-3.5" aria-label="Ejemplo de distribución de carga semanal">
            {load.map((value, index) => (
              <div key={days[index]} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <div className="flex h-full w-full items-end">
                  <div className={`w-full rounded-t-md transition-all duration-300 ${value > 0 ? "bg-signal hover:bg-signal/85" : "bg-line"}`} style={{ height: `${Math.max(value, 5)}%` }} />
                </div>
                <span className="text-[11px] font-bold text-muted">{days[index]}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Distribución de carga de una semana de ejemplo.</p>
        </div>
        <div className="flex flex-col justify-between rounded-xl border border-line bg-canvas/20 p-3.5">
          <div>
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-signal" />
              <p className="text-xs font-bold uppercase tracking-wider text-ink">Plan semanal sugerido</p>
            </div>
            <ul className="mt-3.5 space-y-2 text-xs">
              <li className="flex items-center justify-between rounded-lg border border-sky/40 bg-sky/20 p-2.5">
                <span><strong>Mar</strong> · Resistencia</span>
                <span className="font-semibold text-muted">60 min</span>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-line bg-paper/80 p-2.5">
                <span><strong>Mié</strong> · Descanso</span>
                <span className="text-muted">Recuperación</span>
              </li>
              <li className="flex items-center justify-between rounded-lg border border-signal/20 bg-signal/10 p-2.5">
                <span><strong>Vie</strong> · Umbral</span>
                <span className="font-semibold text-signal">45 min</span>
              </li>
            </ul>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-muted border-t border-line/60 pt-2.5">Los datos son ilustrativos; no representan resultados reales.</p>
        </div>
      </div>
    </div>
  );
}
