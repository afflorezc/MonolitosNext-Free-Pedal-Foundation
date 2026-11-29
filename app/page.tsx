import Image from "next/image";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { LandingPreview } from "@/components/landing-preview";
import { CalendarIcon, ChatIcon, ToolsIcon } from "@/components/icons";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main>
        <section className="mx-auto grid w-full max-w-[1240px] items-center gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14 lg:py-24">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-signal">Entrenamiento de ciclismo basado en datos</p>
            <h1 className="mt-4 max-w-xl font-display text-6xl font-bold leading-[0.92] tracking-[-0.015em] sm:text-7xl lg:text-8xl">
              Entrena ciclismo con un asistente que comprende tus métricas.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Free Pedal transforma tu FTP, TSS y zonas de intensidad en explicaciones claras, gráficos y planes semanales listos para guardar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/register" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-signal px-6 font-bold text-white hover:bg-ink">
                Crear cuenta
              </Link>
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-control px-6 font-bold hover:border-ink">
                Iniciar sesión
              </Link>
            </div>
            <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted">
              Consultas privadas, calculadoras técnicas precisas y un calendario para organizar tu semana de entrenamiento.
            </p>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] border border-line bg-ink sm:aspect-[16/11]">
            <Image
              src="/images/landing/hero-cycling.jpg"
              alt="Ciclista amateur pedaleando en una ruta abierta"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 52vw"
              className="object-cover"
            />
            <div className="absolute bottom-4 left-4 right-4 rounded-xl border border-paper/30 bg-ink/90 p-4 text-paper sm:bottom-5 sm:left-5 sm:right-auto sm:max-w-xs">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-sky">Del dato al plan</p>
              <p className="mt-1 font-display text-2xl font-bold">Comprende la carga antes de sumar kilómetros.</p>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-paper">
          <div className="mx-auto grid w-full max-w-[1240px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
            <LandingPreview />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-signal">Respuestas estructuradas</p>
              <h2 className="mt-3 max-w-lg font-display text-5xl font-bold leading-none sm:text-6xl">Más que texto plano, información práctica.</h2>
              <p className="mt-5 max-w-lg leading-relaxed text-muted">
                Al calcular zonas, TSS o una rutina semanal, la plataforma presenta indicadores clave, gráficos, tablas y un calendario editable.
              </p>
              <ul className="mt-6 space-y-4">
                <li className="flex gap-3">
                  <ToolsIcon className="mt-0.5 h-5 w-5 shrink-0 text-signal" />
                  <div><p className="font-bold">Cálculos precisos y verificables</p><p className="text-sm leading-relaxed text-muted">Fórmulas estándar de ciclismo, sin estimaciones arbitrarias.</p></div>
                </li>
                <li className="flex gap-3">
                  <CalendarIcon className="mt-0.5 h-5 w-5 shrink-0 text-signal" />
                  <div><p className="font-bold">Planes guardables</p><p className="text-sm leading-relaxed text-muted">Traslada la semana propuesta a tu calendario y ajústala según tu disponibilidad.</p></div>
                </li>
                <li className="flex gap-3">
                  <ChatIcon className="mt-0.5 h-5 w-5 shrink-0 text-signal" />
                  <div><p className="font-bold">Historial siempre disponible</p><p className="text-sm leading-relaxed text-muted">Retoma tus conversaciones y resultados guardados cuando lo necesites.</p></div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-[1240px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:py-24">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[24px] border border-line">
            <Image
              src="/images/landing/supporting-cycling.jpg"
              alt="Ciclista preparándose para una salida de entrenamiento"
              width={1600}
              height={1000}
              loading="lazy"
              sizes="(max-width: 1024px) 100vw, 52vw"
              className="object-cover"
            />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-signal">Planificación semanal</p>
            <h2 className="mt-3 font-display text-5xl font-bold leading-none sm:text-6xl">Planificar también incluye descansar.</h2>
            <p className="mt-5 leading-relaxed text-muted">
              Organiza sesiones exigentes, rodajes de fondo y días de recuperación en una vista semanal ordenada, adaptada también a dispositivos móviles.
            </p>
            <Link href="/register" className="mt-7 inline-flex min-h-12 items-center justify-center rounded-xl bg-ink px-6 font-bold text-white hover:bg-signal">
              Comenzar mi plan
            </Link>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1240px] px-5 pb-16 sm:px-8 sm:pb-20">
          <div className="rounded-[24px] border border-line bg-sky/35 p-6 sm:p-10">
            <h2 className="max-w-2xl font-display text-4xl font-bold leading-none sm:text-5xl">Información orientativa, límites claros.</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted">
              Free Pedal no emite diagnósticos médicos ni sustituye la asesoría de un profesional. Ante dolor, lesión o cualquier condición de salud, consulta con un profesional sanitario.
            </p>
          </div>
        </section>
      </main>
      <footer className="border-t border-line px-5 py-6 text-sm text-muted sm:px-8">
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>Free Pedal · Entrenamiento de ciclismo amateur</p>
          <p>Planes, métricas y conversaciones privadas.</p>
        </div>
      </footer>
    </div>
  );
}
