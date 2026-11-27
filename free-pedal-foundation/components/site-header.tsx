import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-paper/90">
      <div className="mx-auto flex h-20 max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <Brand />
        <nav aria-label="Navegación principal" className="flex items-center gap-2 sm:gap-4">
          <Link href="/login" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-ink hover:text-signal">
            Iniciar sesión
          </Link>
          <Link href="/register" className="inline-flex min-h-11 items-center rounded-xl bg-signal px-4 py-2 text-sm font-bold text-white hover:bg-ink">
            Crear cuenta
          </Link>
        </nav>
      </div>
    </header>
  );
}
