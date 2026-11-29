import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import type { SessionUser } from "@/lib/types";

export function AppShell({
  user,
  children,
  className = "",
  style,
}: {
  user: SessionUser;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`flex flex-col ${className || "min-h-dvh"}`} style={style}>
      <AppHeader user={user} />
      <div className="flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
