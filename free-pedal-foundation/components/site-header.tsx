import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md shadow-[0_1px_3px_rgb(23_53_43/0.03)]">
      <div className="mx-auto flex h-20 max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <Brand />
        <nav aria-label="Navegación principal" className="flex items-center gap-2 sm:gap-3">
          <Link href="/login" className="inline-flex min-h-11 items-center px-4 text-sm font-semibold text-ink transition-colors hover:text-signal">
            Iniciar sesión
          </Link>
          <Link href="/register" className="inline-flex min-h-11 items-center rounded-xl bg-signal px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-ink hover:shadow">
            Crear cuenta
          </Link>
        </nav>
      </div>
    </header>
  );
}
