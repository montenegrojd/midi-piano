"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./MainNav.module.css";

const ITEMS = [
  { href: "/", label: "Pieces", isActive: (p: string) => p === "/" || p.startsWith("/pieces") },
  { href: "/drills", label: "Drills", isActive: (p: string) => p.startsWith("/drills") },
  { href: "/metronome", label: "Metronome", isActive: (p: string) => p.startsWith("/metronome") },
];

/** The site-wide header: the three main sections, with the current one highlighted (a piece's page counts as Pieces, and so on). */
export default function MainNav() {
  const pathname = usePathname();
  return (
    <header className={styles.bar}>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" className={styles.brand}>
          Piano Practice
        </Link>
        <div className={styles.items}>
          {ITEMS.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link key={item.href} href={item.href} className={`${styles.item} ${active ? styles.active : ""}`} aria-current={active ? "page" : undefined}>
                {item.label}
              </Link>
            );
          })}
        </div>
        <Link href="/midi-diagnostics" className={`${styles.diag} ${pathname.startsWith("/midi-diagnostics") ? styles.active : ""}`}>
          MIDI diagnostics
        </Link>
      </nav>
    </header>
  );
}
