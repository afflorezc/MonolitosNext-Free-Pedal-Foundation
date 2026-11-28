import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { AdminNav } from "@/components/admin/admin-nav";
import type { SessionUser } from "@/lib/types";

export function AdminPageShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
        <AdminNav />
        <div className="mt-8">{children}</div>
      </main>
    </AppShell>
  );
}
