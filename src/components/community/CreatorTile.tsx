import Image from "next/image";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatPrice } from "@/lib/format";

interface Props {
  href: string;
  name: string;
  bio?: string | null;
  avatarUrl?: string | null;
  price?: number | null;
  /** A short line of facts, e.g. recipes or members. */
  facts: string;
  badge?: string;
  /** What pressing the tile does, e.g. "Join"; shown as a button. */
  action?: string;
}

/** One creator as a person to follow: face, words, and what joining costs. */
export async function CreatorTile({ href, name, bio, avatarUrl, price, facts, badge, action }: Props) {
  const t = await getT();
  return (
    <Link href={href} className="group flex h-full gap-4 rounded-[1.75rem] border border-amber-200 bg-amber-100/60 p-5 transition-colors hover:border-amber-400 sm:p-6">
      {avatarUrl ? (
        <Image src={avatarUrl} alt="" width={72} height={72} className="h-[4.5rem] w-[4.5rem] shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-full bg-sage-100 font-serif text-3xl text-sage-700" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-serif text-xl font-medium text-amber-950 group-hover:text-amber-700">{name}</span>
          {badge && <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-xs font-semibold text-sage-700">{badge}</span>}
        </span>
        {bio && <span className="mt-1 line-clamp-2 text-sm text-amber-900">{bio}</span>}
        <span className="mt-2 block text-sm text-amber-600">{facts}{price ? ` · ${t("sub.perMonth", { price: formatPrice(price, "UZS", t) })}` : ""}</span>
        {action && <span className="mt-3 inline-flex h-10 items-center rounded-full bg-clay-400 px-4 text-sm font-semibold text-white transition-colors group-hover:bg-amber-700">{action}</span>}
      </span>
    </Link>
  );
}
