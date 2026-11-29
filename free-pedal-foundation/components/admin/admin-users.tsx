"use client";

import { useCallback, useState } from "react";
import { apiRequest } from "@/lib/client/api";
import type { AdminUser } from "@/lib/types";

export function AdminUsers({ initialUsers }: { initialUsers: AdminUser[] }) {
  const [users, setUsers] = useState(initialUsers);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (role) params.set("role", role);
    if (active) params.set("isActive", active);
    const result = await apiRequest<{ users: AdminUser[] }>(`/api/admin/users?${params}`);
    setUsers(result.users);
  }, [search, role, active]);

  async function update(user: AdminUser, changes: Partial<Pick<AdminUser, "role" | "isActive">>) {
    if (pendingId) return;
    setPendingId(user.id);
    setError(null);
    try {
      const result = await apiRequest<{ user: AdminUser }>(`/api/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify(changes) });
      setUsers((current) => current.map((item) => item.id === user.id ? result.user : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo actualizar el usuario.");
    } finally {
      setPendingId(null);
    }
  }

  async function resetPassword(user: AdminUser) {
    if (!password || pendingId) return;
    setPendingId(user.id);
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${user.id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: password }) });
      setResetId(null);
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo restablecer la contraseña.");
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div>
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-signal">Cuentas y permisos</p>
        <h1 className="mt-2 font-display text-5xl font-bold">Usuarios</h1>
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar nombre o correo" className="min-h-12 flex-1 rounded-xl border border-control bg-paper px-4" />
        <select value={role} onChange={(event) => setRole(event.target.value)} className="min-h-12 flex-1 rounded-xl border border-control bg-paper px-4"><option value="">Todos los roles</option><option value="USER">USER</option><option value="ADMIN">ADMIN</option></select>
        <select value={active} onChange={(event) => setActive(event.target.value)} className="min-h-12 flex-1 rounded-xl border border-control bg-paper px-4"><option value="">Todos los estados</option><option value="true">Activos</option><option value="false">Inactivos</option></select>
        <button type="button" onClick={() => void load()} className="min-h-12 shrink-0 rounded-xl border border-control bg-paper px-4 font-semibold text-ink transition-colors hover:border-signal hover:text-signal sm:ml-auto">Aplicar filtros</button>
      </div>
      {error ? <p role="alert" className="mt-4 rounded-xl border border-signal/30 bg-signal/5 p-3 text-sm font-semibold text-signal">{error}</p> : null}
      <div className="artifact-scroll mt-6 rounded-2xl border border-line bg-paper">
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead className="bg-canvas"><tr>{["Usuario", "Rol", "Activo", "Acciones"].map((label) => <th key={label} className="border-b border-line px-4 py-3 text-left font-bold">{label}</th>)}</tr></thead>
          <tbody>{users.map((user) => <tr key={user.id} className="border-b border-line last:border-0">
            <td className="px-4 py-3"><p className="font-bold">{user.fullName}</p><p className="text-xs text-muted">{user.email}</p></td>
            <td className="px-4 py-3"><select aria-label={`Rol de ${user.fullName}`} value={user.role} onChange={(event) => void update(user, { role: event.target.value as AdminUser["role"] })} className="min-h-10 rounded-lg border border-control bg-paper px-2"><option value="USER">USER</option><option value="ADMIN">ADMIN</option></select></td>
            <td className="px-4 py-3"><label className="flex items-center gap-2"><input type="checkbox" checked={user.isActive} onChange={(event) => void update(user, { isActive: event.target.checked })} className="h-5 w-5 accent-signal" /> {user.isActive ? "Sí" : "No"}</label></td>
            <td className="px-4 py-3">{resetId === user.id ? <div className="flex flex-wrap items-center gap-2"><input type="password" minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nueva contraseña" className="min-h-10 rounded-lg border border-control px-2" /><button type="button" onClick={() => void resetPassword(user)} className="min-h-10 rounded-lg bg-signal px-3 font-bold text-white">Guardar</button><button type="button" onClick={() => { setResetId(null); setPassword(""); }} className="min-h-10 rounded-lg border border-control px-3">Cancelar</button></div> : <button type="button" onClick={() => setResetId(user.id)} className="min-h-10 rounded-lg border border-control px-3 font-semibold">Restablecer contraseña</button>}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
