"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrent } from "@/components/layout/NavLinks";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

interface Item {
  label: string;
  href: string;
}

export function MobileMenu({ items, children }: { items: Item[]; children?: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  // The most exact match wins: on "create recipe" only that line is lit, not the studio above it.
  const here = items.filter((i) => isCurrent(pathname, i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? t("nav.closeMenu") : t("nav.openMenu")}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 items-center justify-center text-amber-950"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <nav id="mobile-menu" aria-label={t("nav.mobile")} className="absolute left-0 right-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-amber-200 bg-amber-50 px-5 pb-24" onClick={() => setOpen(false)}>
          <ul className="divide-y divide-amber-200">
            {items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={here === i.href ? "page" : undefined} className={cn("flex items-center gap-3 py-4 text-lg", here === i.href ? "font-semibold text-amber-800" : "font-medium text-amber-950")}>
                  {here === i.href && <span className="h-6 w-1 rounded-full bg-clay-400" aria-hidden="true" />}
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
          {children}
        </nav>
      )}
    </div>
  );
}
