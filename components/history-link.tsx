"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export function HistoryLink({
  className,
  children,
  ariaLabel,
}: {
  className?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <Link
      href="/chat"
      prefetch={false}
      aria-label={ariaLabel}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        // Full reload so the history page always fetches fresh conversation titles.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/chat");
      }}
    >
      {children}
    </Link>
  );
}
