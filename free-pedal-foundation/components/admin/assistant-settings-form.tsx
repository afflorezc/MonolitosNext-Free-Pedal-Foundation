"use client";

import { useState, type FormEvent } from "react";
import { apiRequest } from "@/lib/client/api";
import type { AIProvider } from "@/lib/ai/contracts";
import { defaultModelForProvider } from "@/lib/ai/models";
import type { AssistantSettings } from "@/lib/types";

const inputClass = "min-h-12 w-full rounded-xl border border-control bg-paper px-4 focus:border-signal";

export function AssistantSettingsForm({ settings }: { settings: AssistantSettings }) {
  const [provider, setProvider] = useState<AIProvider>(settings.provider);
  const [model, setModel] = useState(settings.model);
  const [modelSuggestion, setModelSuggestion] = useState<string | null>(null);
  const [temperature, setTemperature] = useState(settings.temperature.toString());
  const [numPredict, setNumPredict] = useState(settings.numPredict.toString());
  const [numCtx, setNumCtx] = useState(settings.numCtx.toString());
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [scopePrompt, setScopePrompt] = useState(settings.scopePrompt);
  const [summaryPrompt, setSummaryPrompt] = useState(settings.summaryPrompt ?? "");
  const [scopeCheck, setScopeCheck] = useState(settings.scopeCheck);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function changeProvider(nextProvider: AIProvider) {
    setProvider(nextProvider);
    setSaved(false);
    setModelSuggestion(nextProvider === provider ? null : defaultModelForProvider(nextProvider));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await apiRequest("/api/admin/assistant", {
        method: "PUT",
        body: JSON.stringify({
          provider,
          model,
          temperature: Number(temperature),
          numPredict: Number(numPredict),
          numCtx: Number(numCtx),
          systemPrompt,
          scopePrompt,
          summaryPrompt: summaryPrompt || null,
          scopeCheck,
          enabled,
        }),
      });
      setModelSuggestion(null);
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo guardar la configuración.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="assistant-provider" className="mb-2 block text-sm font-bold">Proveedor</label>
          <select id="assistant-provider" value={provider} onChange={(event) => changeProvider(event.target.value as AIProvider)} className={inputClass}>
            <option value="ollama">Ollama</option>
            <option value="deepseek">DeepSeek</option>
            <option value="openai">OpenCode / OpenAI-compatible</option>
          </select>
        </div>
        <div>
          <label htmlFor="assistant-model" className="mb-2 block text-sm font-bold">Modelo</label>
          <input id="assistant-model" required maxLength={80} value={model} onChange={(event) => { setModel(event.target.value); setSaved(false); }} aria-describedby="assistant-model-help" className={inputClass} />
          <p id="assistant-model-help" className="mt-2 text-xs text-muted">El modelo pertenece al proveedor seleccionado. Revísalo antes de guardar.</p>
          {modelSuggestion ? (
            <button type="button" onClick={() => { setModel(modelSuggestion); setModelSuggestion(null); setSaved(false); }} className="mt-2 min-h-11 text-sm font-bold text-signal underline underline-offset-4">
              Usar {modelSuggestion}
            </button>
          ) : null}
        </div>
        <div>
          <label htmlFor="assistant-temperature" className="mb-2 block text-sm font-bold">Temperatura</label>
          <input id="assistant-temperature" type="number" min="0" max="2" step="0.05" required value={temperature} onChange={(event) => setTemperature(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="assistant-predict" className="mb-2 block text-sm font-bold">Máximo de tokens</label>
          <input id="assistant-predict" type="number" min="1" max="8192" required value={numPredict} onChange={(event) => setNumPredict(event.target.value)} className={inputClass} />
          <p className="mt-2 text-xs text-muted">Ollama: num_predict. DeepSeek y OpenAI-compatible: max_tokens.</p>
        </div>
        <div>
          <label htmlFor="assistant-context" className="mb-2 block text-sm font-bold">Contexto (Ollama)</label>
          <input id="assistant-context" type="number" min="512" max="32768" required disabled={provider !== "ollama"} value={numCtx} onChange={(event) => setNumCtx(event.target.value)} className={`${inputClass} disabled:bg-canvas disabled:text-muted`} />
          <p className="mt-2 text-xs text-muted">Los proveedores OpenAI-compatible administran su propia ventana de contexto.</p>
        </div>
      </div>
      <div>
        <label htmlFor="system-prompt" className="mb-2 block text-sm font-bold">System prompt</label>
        <textarea id="system-prompt" required maxLength={50000} rows={8} value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} className={`${inputClass} py-3`} />
      </div>
      <div>
        <label htmlFor="scope-prompt" className="mb-2 block text-sm font-bold">Scope prompt</label>
        <textarea id="scope-prompt" required maxLength={50000} rows={5} value={scopePrompt} onChange={(event) => setScopePrompt(event.target.value)} className={`${inputClass} py-3`} />
      </div>
      <div>
        <label htmlFor="summary-prompt" className="mb-2 block text-sm font-bold">Summary prompt</label>
        <textarea id="summary-prompt" maxLength={50000} rows={5} value={summaryPrompt} onChange={(event) => setSummaryPrompt(event.target.value)} className={`${inputClass} py-3`} />
      </div>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2"><input type="checkbox" checked={scopeCheck} onChange={(event) => setScopeCheck(event.target.checked)} className="h-5 w-5 accent-signal" /> Control de alcance</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="h-5 w-5 accent-signal" /> Asistente habilitado</label>
      </div>
      {error ? <p role="alert" className="rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      {saved ? <p role="status" className="rounded-xl border border-success/30 bg-success/5 p-3 text-sm font-semibold text-success">Configuración guardada.</p> : null}
      <button type="submit" disabled={pending} className="min-h-12 rounded-xl bg-signal px-6 font-bold text-white disabled:opacity-60">{pending ? "Guardando…" : "Guardar configuración"}</button>
    </form>
  );
}
