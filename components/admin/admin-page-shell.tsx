import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { AdminNav } from "@/components/admin/admin-nav";
import type { SessionUser } from "@/lib/types";

export function AdminPageShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  return (
    <AppShell user={user}>
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
        <div className="overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_18px_45px_rgb(23_53_43/0.08)]">
          <div
            aria-hidden="true"
            className="flex items-center gap-2 border-b border-line/70 bg-canvas/80 px-4 py-2.5"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-signal/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
            <span className="ml-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              Panel de administración
            </span>
          </div>
          <div className="bg-canvas/60 px-2 pt-2 sm:px-3">
            <AdminNav />
          </div>
          <div className="border-t border-line p-5 sm:p-8">{children}</div>
        </div>
      </main>
    </AppShell>
  );
}
