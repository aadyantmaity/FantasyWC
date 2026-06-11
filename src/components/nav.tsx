import Link from "next/link";
import { Trophy } from "lucide-react";

const links = [
  { href: "/", label: "Home" },
  { href: "/leagues", label: "Leagues" },
  { href: "/scoring", label: "Scoring" },
  { href: "/rules", label: "Rules" },
];

export function Nav() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-zinc-950/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-wc-gold">
          <Trophy className="h-5 w-5" />
          <span>WC Fantasy 2026</span>
        </Link>
        <nav className="flex gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
