"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Application route error", error.digest ?? "unknown");
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="max-w-lg rounded-[20px] border border-line bg-paper p-8 text-center shadow-panel">
        <h1 className="font-display text-5xl font-bold">No pudimos cargar esta sección</h1>
        <p className="mt-4 leading-relaxed text-muted">Revisa tu conexión o la configuración del servidor e inténtalo nuevamente.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={reset} className="min-h-11 rounded-xl bg-signal px-5 font-bold text-white">Reintentar</button>
          <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line px-5 font-bold">Ir al inicio</Link>
        </div>
      </div>
    </main>
  );
}
