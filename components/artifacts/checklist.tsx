"use client";

import { useId, useState } from "react";
import type { ChecklistArtifact } from "@/lib/artifacts/types";

export function Checklist({ artifact }: { artifact: ChecklistArtifact }) {
  const id = useId();
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(artifact.data.items.map((item) => [item.id, item.checked ?? false])),
  );

  return (
    <section aria-labelledby={`${artifact.id}-title`} className="min-w-0 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <h3 id={`${artifact.id}-title`} className="min-w-0 break-words text-base font-bold [overflow-wrap:anywhere]">{artifact.title}</h3>
      <ul className="mt-4 space-y-3">
        {artifact.data.items.map((item) => (
          <li key={item.id} className="flex min-w-0 items-start gap-3 rounded-xl bg-canvas/60 p-3">
            <input
              id={`${id}-${item.id}`}
              type="checkbox"
              checked={checked[item.id] ?? false}
              onChange={(event) => setChecked((current) => ({ ...current, [item.id]: event.target.checked }))}
              className="mt-1 h-5 w-5 shrink-0 accent-signal"
            />
            <div className="min-w-0">
              <label htmlFor={`${id}-${item.id}`} className="cursor-pointer break-words text-sm font-semibold leading-relaxed [overflow-wrap:anywhere]">
                {item.label}
              </label>
              {item.detail ? <p className="mt-1 min-w-0 break-words text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{item.detail}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      {artifact.data.note ? <p className="mt-3 text-xs text-muted">{artifact.data.note}</p> : null}
    </section>
  );
}
