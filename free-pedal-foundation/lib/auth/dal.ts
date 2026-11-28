import { cache } from "react";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { authProviderUnavailableError, isMissingSessionError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/server";
import type { SessionUser } from "@/lib/types";

export const getSession = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isMissingSessionError(error)) throw authProviderUnavailableError();
  if (error || !data.user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    throw authProviderUnavailableError();
  }
  if (!profile) return null;

  return {
    id: profile.id,
    email: profile.email ?? data.user.email ?? "",
    fullName: profile.full_name,
    role: profile.role,
    isActive: profile.is_active,
  };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) {
    throw new AppError("Iniciá sesión para continuar.", 401, "UNAUTHENTICATED");
  }
  return user;
}

export async function requireActiveUser(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isActive) {
    throw new AppError("Tu cuenta está desactivada.", 403, "INACTIVE_USER");
  }
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireActiveUser();
  if (user.role !== "ADMIN") {
    throw new AppError("Se requiere rol ADMIN.", 403, "ADMIN_REQUIRED");
  }
  return user;
}

export async function requireAdminPage(): Promise<SessionUser> {
  try {
    return await requireAdmin();
  } catch {
    redirect("/chat");
  }
}

export async function requireActiveUserPage(): Promise<SessionUser> {
  try {
    return await requireActiveUser();
  } catch (error) {
    if (error instanceof AppError && error.status === 503) {
      redirect("/login?error=auth-unavailable");
    }
    if (error instanceof AppError && error.status === 403) {
      redirect("/login?error=inactive");
    }
    redirect("/login");
  }
}
