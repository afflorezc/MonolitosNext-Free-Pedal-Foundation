import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/archivo";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Free Pedal — Entrena ciclismo con criterio",
    template: "%s · Free Pedal",
  },
  description:
    "Asistente de entrenamiento de ciclismo amateur para planificar sesiones, interpretar FTP, TSS y zonas, y gestionar la recuperación.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className="h-full">
      <body className="min-h-full bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
