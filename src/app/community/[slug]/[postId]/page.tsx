import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
import { CommentForm, DeleteButton, WinnerButton } from "@/components/community/PostControls";
import { Container } from "@/components/ui/Container";
import { getLocale, getT } from "@/i18n/server";
import { formatRelative } from "@/lib/format";
import { getCurrentUser } from "@/server/auth";
import { getCommunityCreator, getMembership, getOpenChallenge, getPost, listComments, listEntries } from "@/server/community";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  // The post's own title stays out: it belongs to a private community.
  return { title: (await getT())("nav.community"), robots: { index: false } };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string; postId: string }> }) {
  const [{ slug, postId }, user, t, locale] = await Promise.all([params, getCurrentUser(), getT(), getLocale()]);
  const creator = await getCommunityCreator({ slug });
  if (!creator || !z.string().uuid().safeParse(postId).success) notFound();
  const base = `/community/${creator.slug}`;
  const membership = await getMembership(user, creator);
  if (!user || !membership) redirect(base);
  const post = await getPost(user.id, creator.id, postId);
  if (!post) notFound();

  const isChallenge = post.kind === "challenge";
  const [comments, entries, openChallenge] = await Promise.all([listComments(post.id), isChallenge ? listEntries(user.id, post.id) : [], isChallenge ? getOpenChallenge(creator.id, post.id) : null]);
  const mayDelete = (authorId: string) => membership.canModerate || authorId === user.id;

  return (
    <Container size="sm" className="space-y-10 py-10 lg:py-16">
      <div>
        <Link href={base} className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm text-amber-600 hover:text-amber-950"><ChevronLeft className="h-4 w-4" aria-hidden="true" />{t("comm.of", { name: creator.name })}</Link>
        <PostCard post={post} t={t} locale={locale} full>
          {membership.canModerate && post.challenge && <WinnerButton postId={post.id} winner={post.isWinner} />}
          {mayDelete(post.authorId) && <DeleteButton kind="post" id={post.id} backTo={base} />}
        </PostCard>
      </div>

      {isChallenge && (
        <section aria-labelledby="entries" className="space-y-5">
          <h2 id="entries" className="text-2xl font-medium text-amber-950">{t("comm.entriesTitle")}</h2>
          {openChallenge ? <PostComposer creatorId={creator.id} canModerate={false} recipes={[]} challengeId={post.id} /> : <p className="text-amber-600">{t("comm.closed")}</p>}
          {entries.map((e) => <PostCard key={e.id} post={{ ...e, challenge: null }} t={t} locale={locale}>{membership.canModerate && <WinnerButton postId={e.id} winner={e.isWinner} />}</PostCard>)}
        </section>
      )}

      <section id="comments" aria-labelledby="comments-title" className="scroll-mt-24 space-y-5">
        <h2 id="comments-title" className="text-2xl font-medium text-amber-950">{t("comm.comments", { count: post.comments })}</h2>
        <ul className="divide-y divide-amber-200">
          {comments.map((c) => (
            <li key={c.id} className="py-4">
              <p className="text-sm text-amber-600">
                <span className="font-medium text-amber-900">{c.authorName}</span>
                {c.authorId === creator.userId && <span className="ml-2 text-xs font-semibold text-amber-800">{t("comm.author")}</span>} · {formatRelative(c.createdAt, t, locale)}
              </p>
              <p className="mt-1 whitespace-pre-line break-words text-amber-950">{c.body}</p>
              {mayDelete(c.authorId) && <DeleteButton kind="comment" id={c.id} />}
            </li>
          ))}
        </ul>
        <CommentForm postId={post.id} />
      </section>
    </Container>
  );
}
