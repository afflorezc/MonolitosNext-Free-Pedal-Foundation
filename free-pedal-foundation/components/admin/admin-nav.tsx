import Link from "next/link";

const links = [
  ["/admin", "Resumen"],
  ["/admin/users", "Usuarios"],
  ["/admin/test-profiles", "Perfiles de prueba"],
  ["/admin/assistant", "Asistente"],
  ["/admin/stats", "Estadísticas"],
  ["/admin/audit", "Auditoría"],
];

export function AdminNav() {
  return (
    <nav aria-label="Administración" className="flex flex-wrap gap-2 border-b border-line pb-5">
      {links.map(([href, label]) => <Link key={href} href={href} className="min-h-10 rounded-xl border border-control bg-paper px-3 py-2 text-sm font-semibold hover:border-ink">{label}</Link>)}
    </nav>
  );
}
