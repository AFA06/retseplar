import { Avatar } from "@/components/community/Avatar";
import { DeleteButton, ReplyButton } from "@/components/community/PostControls";
import type { Locale, TFunction } from "@/i18n/core";
import { formatRelative } from "@/lib/format";
import type { CommunityComment } from "@/server/community";

interface Props {
  comments: CommunityComment[];
  postId: string;
  creator: { userId: string | null; avatarUrl: string | null };
  mayDelete: (authorId: string) => boolean;
  t: TFunction;
  locale: Locale;
  depth?: number;
}

/** Past this, answers stay in line instead of moving further right: a phone has no room for more. */
const MAX_INDENT = 4;

/** The conversation under a post, each answer joined by a line to the comment it answers. */
export function CommentThread({ comments, postId, creator, mayDelete, t, locale, depth = 0 }: Props) {
  if (comments.length === 0) return null;
  return (
    <ul className={depth === 0 ? "space-y-5" : depth <= MAX_INDENT ? "mt-3 space-y-4 border-l-2 border-amber-200 pl-3 sm:pl-5" : "mt-3 space-y-4"}>
      {comments.map((c) => {
        const byCreator = c.authorId === creator.userId;
        return (
          <li key={c.id}>
            <div className="flex gap-2.5 sm:gap-3">
              <Avatar name={c.authorName} src={byCreator ? creator.avatarUrl : null} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-amber-600">
                  <span className="font-semibold text-amber-950">{c.authorName}</span>
                  {byCreator && <span className="rounded-full bg-clay-400 px-2 py-0.5 text-[0.7rem] font-semibold text-white">{t("comm.author")}</span>}
                  <span>{formatRelative(c.createdAt, t, locale)}</span>
                </p>
                <p className="mt-1 whitespace-pre-line break-words text-amber-950">{c.body}</p>
                <div className="flex flex-wrap items-center gap-x-5">
                  <ReplyButton postId={postId} parentId={c.id} />
                  {mayDelete(c.authorId) && <DeleteButton kind="comment" id={c.id} />}
                </div>
              </div>
            </div>
            <CommentThread comments={c.replies} postId={postId} creator={creator} mayDelete={mayDelete} t={t} locale={locale} depth={depth + 1} />
          </li>
        );
      })}
    </ul>
  );
}
