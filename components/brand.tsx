import Link from "next/link";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-2.5 rounded-md font-display text-2xl font-bold tracking-[-0.02em]"
      aria-label="Free Pedal, inicio"
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
        aria-hidden="true"
        className={inverse ? "text-paper" : "text-ink"}
      >
        <circle cx="15" cy="15" r="11.5" stroke="currentColor" strokeWidth="2" />
        <circle cx="15" cy="15" r="2.5" fill="currentColor" />
        <path d="M15 3.5v9M15 17.5v9M3.5 15h9M17.5 15h9" stroke="currentColor" strokeWidth="1.5" />
        <path d="M15 15 23 7" stroke="#BD3F20" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <span>FREE PEDAL</span>
    </Link>
  );
}
