import { AppError } from "@/lib/errors";
import type { AdminUser, UserRole } from "@/lib/types";

export interface AdminUserChanges {
  role?: UserRole;
  isActive?: boolean;
}

export function assertAdminUserUpdate(input: {
  adminId: string;
  user: AdminUser;
  changes: AdminUserChanges;
  otherActiveAdmins: number;
}): void {
  const { adminId, user, changes, otherActiveAdmins } = input;
  if (Object.keys(changes).length === 0) {
    throw new AppError("No se indicó ningún cambio.", 400, "INVALID_ADMIN_UPDATE");
  }
  if (user.id === adminId && (changes.role === "USER" || changes.isActive === false)) {
    throw new AppError("El administrador no puede degradar ni desactivar su propia cuenta.", 403, "SELF_ADMIN_CHANGE");
  }
  const removesActiveAdmin = user.role === "ADMIN" && user.isActive && (
    changes.role === "USER" || changes.isActive === false
  );
  if (removesActiveAdmin && otherActiveAdmins === 0) {
    throw new AppError("No se puede degradar ni desactivar al último administrador activo.", 409, "LAST_ADMIN");
  }
}

export function assertUniqueLabels(labels: string[], existingLabels: string[]): void {
  const normalized = labels.map((label) => label.trim());
  if (new Set(normalized).size !== normalized.length || normalized.some((label) => existingLabels.includes(label))) {
    throw new AppError("Hay etiquetas duplicadas o ya existentes.", 409, "PROFILE_LABEL_EXISTS");
  }
}
