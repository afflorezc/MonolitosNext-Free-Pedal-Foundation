"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartIcon,
  ClipboardIcon,
  DashboardIcon,
  ProfileIcon,
  SparklesIcon,
  UsersIcon,
} from "@/components/icons";

const links = [
  { href: "/admin", label: "Resumen", icon: DashboardIcon },
  { href: "/admin/users", label: "Usuarios", icon: UsersIcon },
  { href: "/admin/test-profiles", label: "Perfiles de prueba", icon: ProfileIcon },
  { href: "/admin/assistant", label: "Asistente", icon: SparklesIcon },
  { href: "/admin/stats", label: "Estadísticas", icon: ChartIcon },
  { href: "/admin/audit", label: "Auditoría", icon: ClipboardIcon },
];

export function AdminNav() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/admin") return pathname === "/admin";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <nav
      aria-label="Administración"
      className="tab-scroll flex items-end gap-1"
    >
      {links.map(({ href, label, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-t-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
              active
                ? "relative z-10 -mb-px border-line border-b-paper bg-paper text-ink shadow-[0_-2px_8px_rgb(23_53_43/0.06)]"
                : "border-transparent text-muted hover:border-line/70 hover:bg-paper/70 hover:text-ink"
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? "text-signal" : "text-signal/70"}`} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
