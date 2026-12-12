import Link from "next/link";
import type { TFunction } from "@/i18n/core";
import { cn } from "@/lib/utils";

/** A row of pill links; the page reads the choice from its address. */
export function FilterPills({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.active ? "page" : undefined} className={cn("flex h-10 shrink-0 items-center rounded-full border px-4 text-sm", i.active ? "border-amber-950 bg-amber-950 font-medium text-amber-50" : "border-amber-200 text-amber-900 hover:border-amber-950")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Pager({ page, hasMore, href, t }: { page: number; hasMore: boolean; href: (page: number) => string; t: TFunction }) {
  if (page === 1 && !hasMore) return null;
  const cls = "inline-flex min-h-11 items-center font-medium text-amber-950 underline underline-offset-4 hover:text-amber-700";
  return (
    <div className="flex justify-between gap-4">
      {page > 1 ? <Link href={href(page - 1)} className={cls}>{t("comm.newer")}</Link> : <span />}
      {hasMore && <Link href={href(page + 1)} className={cls}>{t("comm.older")}</Link>}
    </div>
  );
}
