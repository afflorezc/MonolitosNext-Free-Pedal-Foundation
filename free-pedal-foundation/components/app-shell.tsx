import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import type { SessionUser } from "@/lib/types";

export function AppShell({
  user,
  children,
  className = "",
}: {
  user: SessionUser;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-h-dvh flex-col ${className}`}>
      <AppHeader user={user} />
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
