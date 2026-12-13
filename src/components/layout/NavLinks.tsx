"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChefHat, House, LogIn, MessagesSquare, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NavItem {
  label: string;
  href: string;
}

/** Is this the section the visitor is in? A section stays lit on the pages inside it; home only on home. */
export function isCurrent(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The links in the top bar on wide screens, with the current section marked. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <ul className="ml-4 hidden items-center gap-1 lg:flex">
      {items.map((link) => {
        const current = isCurrent(pathname, link.href);
        return (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "relative flex h-16 items-center px-3.5 text-[0.95rem] transition-colors",
                current ? "font-semibold text-amber-950" : "text-amber-600 hover:text-amber-950",
              )}
            >
              {link.label}
              {current && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-clay-400" aria-hidden="true" />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const ICONS: Record<string, LucideIcon> = { "/": House, "/recipes": BookOpen, "/community": MessagesSquare, "/account": ChefHat, "/auth/login": LogIn };

/**
 * On phones the main sections sit under the thumb, and the lit one says where you are. A recipe's own page keeps
 * that space for its "cook" button, and the sign-in pages for the keyboard.
 */
export function BottomNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  if (/^\/recipes\/[^/]+/.test(pathname) || pathname.startsWith("/auth/")) return null;
  return (
    <>
      <div className="h-[calc(4rem+env(safe-area-inset-bottom))] lg:hidden" aria-hidden="true" />
      <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-200 bg-amber-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <ul className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
          {items.map(({ href, label: text }) => {
            const current = isCurrent(pathname, href);
            const Icon = ICONS[href] ?? House;
            return (
              <li key={href} className="min-w-0">
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn("flex h-16 flex-col items-center justify-center gap-1 px-1 text-[0.7rem]", current ? "font-semibold text-amber-950" : "text-amber-600")}
                >
                  <span className={cn("flex h-7 w-14 items-center justify-center rounded-full transition-colors", current && "bg-clay-400 text-white")}>
                    <Icon className="h-5 w-5" strokeWidth={current ? 2.25 : 1.75} aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate">{text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
