import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="max-w-lg text-center">
        <p className="font-display text-7xl font-bold text-signal">404</p>
        <h1 className="mt-3 font-display text-5xl font-bold">Esta ruta no existe</h1>
        <p className="mt-4 leading-relaxed text-muted">Puede que la conversación se haya eliminado o que el enlace sea incorrecto.</p>
        <Link href="/chat" className="mt-7 inline-flex min-h-11 items-center rounded-xl bg-ink px-5 font-bold text-white">Ir a mis conversaciones</Link>
      </div>
    </main>
  );
}
