"use client";

import Image from "next/image";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTENT_SAFETY_MESSAGE,
  checkTextSafety,
  notifyModerationToast,
} from "@/lib/moderation";
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { useMutation, useQuery } from "convex/react";
import { Heart, LoaderCircle, MessageCircle, Reply } from "lucide-react";
import { useState } from "react";

const reactionEmojis = ["❤️", "🥹", "😂", "✨", "🥳"] as const;

export function MemoryInteractionActions({
  memoryId,
  onComment,
  onShare,
}: {
  memoryId: Id<"memories">;
  onComment: () => void;
  onShare?: () => void;
}) {
  const summary = useQuery(api.interactions.getSummary, { memoryId });
  const toggleLike = useMutation(api.interactions.toggleLike);
  const toggleReaction = useMutation(api.interactions.toggleReaction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleLike() {
    setBusy(true);
    setError("");
    try {
      await toggleLike({ memoryId });
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not update the like."));
    } finally {
      setBusy(false);
    }
  }

  async function handleReaction(emoji: (typeof reactionEmojis)[number]) {
    setBusy(true);
    setError("");
    try {
      await toggleReaction({ memoryId, emoji });
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not add your reaction."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-border/70 px-3 py-2">
      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={summary?.isLiked ? "Unlike memory" : "Like memory"}
          aria-pressed={summary?.isLiked ?? false}
          disabled={busy}
          onClick={() => void handleLike()}
          className="h-9 rounded-full px-3 text-muted-foreground hover:text-rose-500"
        >
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Heart className={`size-4 ${summary?.isLiked ? "fill-rose-500 text-rose-500" : ""}`} />
          )}
          <span>{summary?.likeCount ?? 0}</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={`View ${summary?.commentCount ?? 0} comments`}
          onClick={onComment}
          className="h-9 rounded-full px-3 text-muted-foreground"
        >
          <MessageCircle className="size-4" />
          <span>{summary?.commentCount ?? 0}</span>
        </Button>
        {onShare && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Share memory"
            onClick={onShare}
            className="ml-auto h-9 rounded-full px-3 text-muted-foreground"
          >
            Share
          </Button>
        )}
          {reactionEmojis.map((emoji) => {
            const reaction = summary?.reactions.find((item) => item.emoji === emoji);
            const selected = summary?.myReaction === emoji;
            return (
              <Button
                key={emoji}
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${selected ? "Remove" : "Add"} ${emoji} reaction${reaction?.count ? `, ${reaction.count} total` : ""}`}
                aria-pressed={selected}
                disabled={busy}
                onClick={() => void handleReaction(emoji)}
                className={`h-9 rounded-full px-2 ${selected ? "bg-primary/10" : "text-muted-foreground"}`}
              >
                <span aria-hidden>{emoji}</span>
                {reaction?.count ? <span>{reaction.count}</span> : null}
              </Button>
            );
          })}
      </div>
      {error && <p role="alert" className="max-w-full break-words px-2 pb-2 text-xs text-destructive [overflow-wrap:anywhere]">{error}</p>}
    </div>
  );
}

type CommentWithReplies = {
  _id: Id<"memoryComments">;
  userId: string;
  authorName: string;
  authorAvatar?: string;
  content: string;
  createdAt: number;
  replies: {
    _id: Id<"memoryComments">;
    userId: string;
    authorName: string;
    authorAvatar?: string;
    content: string;
    createdAt: number;
  }[];
};

export function MemoryCommentsSection({
  memoryId,
  active,
  compact = false,
}: {
  memoryId: Id<"memories">;
  active: boolean;
  compact?: boolean;
}) {
  const comments = useQuery(
    api.interactions.getComments,
    active ? { memoryId } : "skip"
  );
  const addComment = useMutation(api.interactions.addComment);
  const [content, setContent] = useState("");
  const [replyContent, setReplyContent] = useState("");
  const [replyTo, setReplyTo] = useState<Id<"memoryComments"> | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submitComment(
    event: React.FormEvent<HTMLFormElement>,
    parentCommentId?: Id<"memoryComments">
  ) {
    event.preventDefault();
    const text = parentCommentId ? replyContent.trim() : content.trim();
    if (!text) return;
    if (!checkTextSafety(text)) {
      notifyModerationToast();
      setError(CONTENT_SAFETY_MESSAGE);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await addComment({
        memoryId,
        content: text,
        parentCommentId,
      });
      if (parentCommentId) {
        setReplyContent("");
        setReplyTo(null);
      } else {
        setContent("");
      }
    } catch (caught) {
      const message = friendlyErrorMessage(caught, "Could not add your comment.");
      if (message === CONTENT_SAFETY_MESSAGE) notifyModerationToast();
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  if (!active) return null;

  return (
    <section className={compact ? "min-w-0 space-y-4 border-t border-border pt-4" : "min-w-0 space-y-4 border-t border-border px-6 py-5"}>
      <h3 className="font-heading text-lg font-semibold">Little notes</h3>
      <form className="space-y-2" onSubmit={(event) => void submitComment(event)}>
        <Textarea
          id={`memory-comment-${memoryId}`}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={1000}
          rows={2}
          placeholder="Leave a kind note…"
          aria-label="Write a comment"
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={saving || !content.trim()}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            Add comment
          </Button>
        </div>
      </form>
      {error && <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
      {comments === undefined ? (
        <p className="text-sm text-muted-foreground">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notes yet. Be the first to leave one.</p>
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <article key={comment._id} className="space-y-3">
              <CommentLine comment={comment} />
              <div className="pl-10">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => {
                    setReplyTo(replyTo === comment._id ? null : comment._id);
                    setReplyContent("");
                    setError("");
                  }}
                >
                  <Reply className="size-3.5" /> Reply
                </Button>
                {comment.replies.map((reply) => (
                  <div key={reply._id} className="mt-2 border-l-2 border-border pl-3">
                    <CommentLine comment={reply} />
                  </div>
                ))}
                {replyTo === comment._id && (
                  <form
                    className="mt-2 space-y-2"
                    onSubmit={(event) => void submitComment(event, comment._id)}
                  >
                    <Textarea
                      value={replyContent}
                      onChange={(event) => setReplyContent(event.target.value)}
                      maxLength={1000}
                      rows={2}
                      placeholder={`Reply to ${comment.authorName}…`}
                      aria-label={`Reply to ${comment.authorName}`}
                    />
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" disabled={saving || !replyContent.trim()}>
                        {saving && <LoaderCircle className="size-4 animate-spin" />}
                        Send reply
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function CommentLine({
  comment,
}: {
  comment: Pick<CommentWithReplies, "authorName" | "authorAvatar" | "content" | "createdAt">;
}) {
  return (
    <div className="flex gap-3">
      {comment.authorAvatar ? (
        <Image src={comment.authorAvatar} alt="" width={32} height={32} unoptimized className="size-8 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
          {comment.authorName.slice(0, 1).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1 rounded-2xl bg-muted/50 px-3 py-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-medium">{comment.authorName}</span>
          <time
            dateTime={new Date(comment.createdAt).toISOString()}
            className="text-[11px] text-muted-foreground"
          >
            {new Intl.DateTimeFormat("en", {
              month: "short",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(comment.createdAt))}
          </time>
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.content}</p>
      </div>
    </div>
  );
}
