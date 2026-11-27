import Image from "next/image";
import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-ink p-10 text-paper lg:flex lg:flex-col lg:justify-between lg:p-14">
        <Image
          src="/images/landing/hero-cycling.jpg"
          alt=""
          fill
          loading="lazy"
          sizes="(min-width: 1024px) 50vw, 0vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-ink/80" aria-hidden="true" />
        <div className="relative"><Brand inverse /></div>
        <div className="relative max-w-lg">
          <p className="font-display text-6xl font-bold leading-[0.9] tracking-[-0.02em]">
            Tu próxima salida empieza con un buen plan.
          </p>
          <p className="mt-6 max-w-md leading-relaxed text-paper/75">
            Guardá tus conversaciones, consultá tus métricas y llevá el plan a tu calendario.
          </p>
        </div>
        <p className="relative text-sm text-paper/65">Free Pedal Coach · Ciclismo amateur</p>
      </section>
      <section className="flex flex-col px-5 py-7 sm:px-10 sm:py-10 lg:px-16 lg:py-12">
        <div className="lg:hidden"><Brand /></div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          {children}
          <p className="mt-8 text-center text-sm text-muted">
            <Link href="/" className="font-semibold text-ink underline underline-offset-4 hover:text-signal">Volver al inicio</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
