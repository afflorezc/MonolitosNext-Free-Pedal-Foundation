"use client";

import { useState, type KeyboardEvent } from "react";
import { CloseIcon } from "@/components/icons";

interface TagInputProps {
  id: string;
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
}

export function TagInput({ id, label, values, onChange, placeholder = "Agregar…" }: TagInputProps) {
  const [draft, setDraft] = useState("");

  function addDraft() {
    const value = draft.trim().replace(/,+$/, "").trim();
    setDraft("");
    if (!value || values.includes(value)) return;
    onChange([...values, value]);
  }

  function remove(value: string) {
    onChange(values.filter((item) => item !== value));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addDraft();
      return;
    }
    if (event.key === "Backspace" && draft.length === 0 && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-bold">{label}</label>
      <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-xl border border-control bg-paper p-2 focus-within:border-signal">
        {values.map((value) => (
          <span key={value} className="inline-flex items-center gap-1 rounded-lg bg-signal/10 px-2 py-1 text-sm font-semibold text-signal">
            {value}
            <button type="button" onClick={() => remove(value)} aria-label={`Eliminar ${value}`} className="inline-flex h-5 w-5 items-center justify-center rounded hover:bg-signal/15">
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={addDraft}
          placeholder={values.length > 0 ? "Agregar…" : placeholder}
          className="min-w-32 flex-1 bg-transparent px-1 py-1 outline-none"
        />
      </div>
      <p className="mt-2 text-xs text-muted">Enter o coma para agregar. Backspace elimina el último.</p>
    </div>
  );
}
