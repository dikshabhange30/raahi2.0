import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ThumbsUp,
  Lightbulb,
  HandHelping,
  MessageSquare,
  Bookmark,
  Pin,
  Trash2,
  CornerDownRight,
  Send,
  Flag,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from './Card';
import Badge from './Badge';
import Button from './Button';
import ReportModal from './ReportModal';

const POST_TYPE_STYLES = {
  discussion: { label: 'Discussion', tone: 'sandstone' },
  question: { label: 'Question', tone: 'terracotta' },
  announcement: { label: 'Announcement', tone: 'haldi' },
  recommendation: { label: 'Help & Recommendation', tone: 'sage' },
};

function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function PostCard({
  post,
  currentUserRole = null,
  showCommunityName = false,
  onPostUpdated,
  onPostRemoved,
}) {
  const { user } = useAuth();
  const [reactions, setReactions] = useState(post.reactions);
  const [isSaved, setIsSaved] = useState(post.is_saved);
  const [isPinned, setIsPinned] = useState(post.is_pinned);
  const [commentCount, setCommentCount] = useState(post.comment_count);

  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [showReportModal, setShowReportModal] = useState(false);

  const isAuthor = user?.id === post.author_id;
  const isModOrOwner =
    currentUserRole === 'owner' || currentUserRole === 'moderator';
  const canParticipate = Boolean(currentUserRole);
  const typeMeta = POST_TYPE_STYLES[post.post_type] || {
    label: post.post_type,
    tone: 'sandstone',
  };

  const handleReact = async (reactionType) => {
    if (!canParticipate) return;
    try {
      const res = await apiClient.post('/reactions', {
        target_type: 'post',
        target_id: post.id,
        reaction_type: reactionType,
      });
      setReactions(res.data);
    } catch {
      // Ignore silent reaction failure
    }
  };

  const handleToggleSave = async () => {
    try {
      const res = await apiClient.post(`/posts/${post.id}/save`);
      setIsSaved(res.data.is_saved);
      onPostUpdated?.();
    } catch {
      // Ignore
    }
  };

  const handleTogglePin = async () => {
    try {
      const res = await apiClient.post(`/posts/${post.id}/pin`);
      setIsPinned(res.data.is_pinned);
      onPostUpdated?.();
    } catch {
      // Ignore
    }
  };

  const handleDeletePost = async () => {
    const promptMsg = isAuthor
      ? 'Delete your post?'
      : 'Remove this post as a community moderator/owner?';
    if (!window.confirm(promptMsg)) return;

    try {
      await apiClient.delete(`/posts/${post.id}`, {
        data: isAuthor ? null : { reason: 'Removed for community guidelines' },
      });
      onPostRemoved?.(post.id);
    } catch {
      // Ignore
    }
  };

  const loadComments = async () => {
    setLoadingComments(true);
    setCommentError('');
    try {
      const res = await apiClient.get(`/posts/${post.id}/comments`);
      setComments(res.data);
      setCommentCount(res.data.length);
    } catch (err) {
      setCommentError(
        err.response?.data?.detail || 'Could not load comments.'
      );
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleComments = async () => {
    const next = !showComments;
    setShowComments(next);
    if (next) {
      await loadComments();
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmittingComment(true);
    setCommentError('');
    try {
      await apiClient.post(`/posts/${post.id}/comments`, {
        content: newComment.trim(),
        parent_comment_id: replyingTo ? replyingTo.id : null,
      });
      setNewComment('');
      setReplyingTo(null);
      await loadComments();
    } catch (err) {
      setCommentError(
        err.response?.data?.detail || 'Failed to post comment.'
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Remove this comment?')) return;
    try {
      await apiClient.delete(`/comments/${commentId}`);
      await loadComments();
    } catch {
      // Ignore
    }
  };

  const handleCommentHelpful = async (commentId) => {
    if (!canParticipate) return;
    try {
      await apiClient.post('/reactions', {
        target_type: 'comment',
        target_id: commentId,
        reaction_type: 'helpful',
      });
      await loadComments();
    } catch {
      // Ignore
    }
  };

  const topLevelComments = comments.filter((c) => !c.parent_comment_id);
  const repliesByParent = comments.reduce((acc, c) => {
    if (c.parent_comment_id) {
      acc[c.parent_comment_id] = acc[c.parent_comment_id] || [];
      acc[c.parent_comment_id].push(c);
    }
    return acc;
  }, {});

  return (
    <Card className="space-y-4">
      {/* Post Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {isPinned && (
              <Badge tone="haldi">
                <Pin className="h-3 w-3" />
                Pinned
              </Badge>
            )}
            <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
            {showCommunityName && (
              <Link
                to={`/app/communities/${post.community_id}`}
                className="text-xs font-semibold text-terracotta hover:underline"
              >
                in {post.community_name}
              </Link>
            )}
          </div>

          <h3 className="font-display text-xl font-semibold text-deep-jamun leading-snug">
            {post.title}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs text-coffee-brown">
            <span className="font-medium text-deep-jamun">
              {post.author_name}
            </span>
            {post.author_role === 'owner' && (
              <Badge tone="terracotta" className="py-0 px-1.5 text-[10px]">
                Creator
              </Badge>
            )}
            {post.author_role === 'moderator' && (
              <Badge tone="sage" className="py-0 px-1.5 text-[10px]">
                Moderator
              </Badge>
            )}
            <span>•</span>
            <span>{formatDate(post.created_at)}</span>
          </div>
        </div>

        {/* Author / Moderator / Report Controls */}
        <div className="flex items-center gap-1.5">
          {!isAuthor && (
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              title="Report post"
              className="rounded-lg p-2 text-coffee-brown hover:bg-terracotta/15 hover:text-terracotta-dark transition-colors cursor-pointer"
            >
              <Flag className="h-4 w-4" />
            </button>
          )}
          {isModOrOwner && (
            <button
              type="button"
              onClick={handleTogglePin}
              title={isPinned ? 'Unpin post' : 'Pin post to top'}
              className={`rounded-lg p-2 text-xs transition-colors cursor-pointer ${
                isPinned
                  ? 'bg-muted-haldi/40 text-deep-jamun'
                  : 'text-coffee-brown hover:bg-old-paper'
              }`}
            >
              <Pin className="h-4 w-4" />
            </button>
          )}
          {(isAuthor || isModOrOwner) && (
            <button
              type="button"
              onClick={handleDeletePost}
              title="Remove post"
              className="rounded-lg p-2 text-coffee-brown hover:bg-terracotta/15 hover:text-terracotta-dark transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Post Body */}
      <p className="text-sm text-deep-jamun/90 whitespace-pre-line leading-relaxed">
        {post.content}
      </p>

      {/* Reaction, Comment & Bookmark Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sandstone pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canParticipate}
            onClick={() => handleReact('like')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
              reactions.user_reaction === 'like'
                ? 'border-terracotta bg-terracotta/15 text-terracotta-dark'
                : 'border-sandstone bg-old-paper/60 text-coffee-brown hover:text-deep-jamun'
            }`}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            <span>Like</span>
            {reactions.like > 0 && <span>({reactions.like})</span>}
          </button>

          <button
            type="button"
            disabled={!canParticipate}
            onClick={() => handleReact('helpful')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
              reactions.user_reaction === 'helpful'
                ? 'border-sage-olive bg-sage-olive/25 text-deep-jamun'
                : 'border-sandstone bg-old-paper/60 text-coffee-brown hover:text-deep-jamun'
            }`}
          >
            <HandHelping className="h-3.5 w-3.5" />
            <span>Helpful</span>
            {reactions.helpful > 0 && <span>({reactions.helpful})</span>}
          </button>

          <button
            type="button"
            disabled={!canParticipate}
            onClick={() => handleReact('insightful')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default ${
              reactions.user_reaction === 'insightful'
                ? 'border-muted-haldi bg-muted-haldi/35 text-deep-jamun'
                : 'border-sandstone bg-old-paper/60 text-coffee-brown hover:text-deep-jamun'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Insightful</span>
            {reactions.insightful > 0 && <span>({reactions.insightful})</span>}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleComments}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sandstone bg-old-paper/60 px-3 py-1.5 text-xs font-medium text-deep-jamun hover:border-terracotta transition-colors cursor-pointer"
          >
            <MessageSquare className="h-3.5 w-3.5 text-terracotta" />
            <span>
              {commentCount} {commentCount === 1 ? 'Reply' : 'Replies'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleSave}
            title={isSaved ? 'Remove from saved posts' : 'Save post'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              isSaved
                ? 'border-terracotta bg-terracotta text-surface'
                : 'border-sandstone bg-old-paper/60 text-coffee-brown hover:text-deep-jamun'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {isSaved ? 'Saved' : 'Save'}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable Comments & Nested Replies Drawer */}
      {showComments && (
        <div className="space-y-4 rounded-xl border border-sandstone bg-old-paper/65 p-4">
          {commentError && (
            <p className="text-xs text-terracotta-dark">{commentError}</p>
          )}

          {loadingComments ? (
            <p className="text-xs text-coffee-brown animate-pulse">
              Loading conversation...
            </p>
          ) : topLevelComments.length === 0 ? (
            <p className="text-xs text-coffee-brown">
              No replies yet. Start the conversation below!
            </p>
          ) : (
            <div className="space-y-3">
              {topLevelComments.map((c) => {
                const childReplies = repliesByParent[c.id] || [];
                const canDeleteC =
                  user?.id === c.author_id || isModOrOwner;

                return (
                  <div key={c.id} className="space-y-2">
                    <div className="rounded-lg border border-sandstone bg-surface p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-deep-jamun">
                            {c.author_name}
                          </span>
                          {c.author_role === 'owner' && (
                            <Badge tone="terracotta" className="py-0 px-1.5 text-[10px]">
                              Creator
                            </Badge>
                          )}
                          {c.author_role === 'moderator' && (
                            <Badge tone="sage" className="py-0 px-1.5 text-[10px]">
                              Mod
                            </Badge>
                          )}
                          <span className="text-dusty-stone">
                            • {formatDate(c.created_at)}
                          </span>
                        </div>
                        {canDeleteC && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-dusty-stone hover:text-terracotta-dark cursor-pointer"
                            title="Delete comment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-deep-jamun whitespace-pre-line">
                        {c.content}
                      </p>

                      {canParticipate && (
                        <div className="flex items-center gap-3 pt-1 text-[11px] text-coffee-brown">
                          <button
                            type="button"
                            onClick={() => handleCommentHelpful(c.id)}
                            className={`hover:text-deep-jamun cursor-pointer ${
                              c.reactions?.user_reaction === 'helpful'
                                ? 'font-semibold text-sage-olive'
                                : ''
                            }`}
                          >
                            Helpful{' '}
                            {c.reactions?.helpful > 0
                              ? `(${c.reactions.helpful})`
                              : ''}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReplyingTo({
                                id: c.id,
                                author_name: c.author_name,
                              })
                            }
                            className="hover:text-terracotta cursor-pointer"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>

                    {childReplies.length > 0 && (
                      <div className="ml-5 space-y-2 border-l-2 border-sandstone pl-3">
                        {childReplies.map((reply) => {
                          const canDeleteR =
                            user?.id === reply.author_id || isModOrOwner;
                          return (
                            <div
                              key={reply.id}
                              className="rounded-lg border border-sandstone bg-surface/90 p-2.5 space-y-1"
                            >
                              <div className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5">
                                  <CornerDownRight className="h-3 w-3 text-terracotta" />
                                  <span className="font-semibold text-deep-jamun">
                                    {reply.author_name}
                                  </span>
                                  {reply.author_role === 'owner' && (
                                    <Badge
                                      tone="terracotta"
                                      className="py-0 px-1.5 text-[10px]"
                                    >
                                      Creator
                                    </Badge>
                                  )}
                                </div>
                                {canDeleteR && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteComment(reply.id)
                                    }
                                    className="text-dusty-stone hover:text-terracotta-dark cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                              <p className="text-xs text-deep-jamun whitespace-pre-line">
                                {reply.content}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canParticipate ? (
            <form onSubmit={handleAddComment} className="space-y-2 pt-1">
              {replyingTo && (
                <div className="flex items-center justify-between rounded-md bg-muted-haldi/30 px-3 py-1.5 text-xs text-deep-jamun">
                  <span>
                    Replying to <strong>{replyingTo.author_name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-terracotta-dark hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder={
                    replyingTo
                      ? `Write a reply to ${replyingTo.author_name}...`
                      : 'Write a helpful comment or answer...'
                  }
                  className="flex-1 rounded-lg border border-sandstone bg-surface px-3 py-2 text-xs sm:text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none"
                />
                <Button
                  type="submit"
                  variant="primary"
                  className="py-2 px-3.5 text-xs shrink-0"
                  disabled={submittingComment || !newComment.trim()}
                >
                  <Send className="h-3.5 w-3.5" />
                  Post
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-coffee-brown italic">
              Join this community to post comments and reactions.
            </p>
          )}
        </div>
      )}

      {showReportModal && (
        <ReportModal
          targetType="post"
          targetId={post.id}
          targetLabel={post.title}
          communityId={post.community_id}
          onClose={() => setShowReportModal(false)}
        />
      )}
    </Card>
  );
}