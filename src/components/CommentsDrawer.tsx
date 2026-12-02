'use client';

import { useEffect, useState, useRef } from 'react';
import { X, Send, CornerDownRight } from 'lucide-react';
import { getPostComments, postComment, getSavedSession, DitsComment } from '@/lib/bsky';
import styles from './CommentsDrawer.module.css';
import RichTextView from './RichTextView';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface ReplyTarget {
    uri: string;
    cid: string;
    authorHandle: string;
}

function countAllComments(items: DitsComment[]): number {
    return items.reduce(
        (sum, item) => sum + 1 + (item.replies ? countAllComments(item.replies) : 0),
        0
    );
}

function appendReplyToTree(
    nodes: DitsComment[],
    parentUri: string,
    newReply: DitsComment
): DitsComment[] {
    return nodes.map((node) => {
        if (node.uri === parentUri) {
            return {
                ...node,
                replies: [...(node.replies || []), newReply],
            };
        }
        if (node.replies && node.replies.length > 0) {
            return {
                ...node,
                replies: appendReplyToTree(node.replies, parentUri, newReply),
            };
        }
        return node;
    });
}

interface CommentNodeProps {
    comment: DitsComment;
    depth?: number;
    canReply: boolean;
    onReplyClick: (target: ReplyTarget) => void;
}

function CommentThreadNode({
    comment,
    depth = 0,
    canReply,
    onReplyClick,
}: CommentNodeProps) {
    const { t } = useI18n();
    const hasReplies = Boolean(comment.replies && comment.replies.length > 0);
    const [expanded, setExpanded] = useState(depth < 2);

    return (
        <div className={depth > 0 ? styles.nestedNode : styles.rootNode}>
            <div className={styles.commentItem}>
                {comment.authorAvatar ? (
                    <img src={comment.authorAvatar} alt={comment.authorHandle} className={styles.avatar} />
                ) : (
                    <div className={styles.avatarFallback}>
                        {comment.authorHandle.at(0)?.toUpperCase()}
                    </div>
                )}

                <div className={styles.commentBody}>
                    <span className={styles.author}>@{comment.authorHandle}</span>
                    <p className={styles.text}>
                        <RichTextView text={comment.text} facets={comment.facets} />
                    </p>

                    {canReply && (
                        <button
                            type="button"
                            onClick={() =>
                                onReplyClick({
                                    uri: comment.uri,
                                    cid: comment.cid,
                                    authorHandle: comment.authorHandle,
                                })
                            }
                            className={styles.replyActionBtn}
                        >
                            {t('common.reply')}
                        </button>
                    )}
                </div>
            </div>

            {hasReplies && (
                <div className={styles.repliesContainer}>
                    {!expanded ? (
                        <button
                            type="button"
                            onClick={() => setExpanded(true)}
                            className={styles.expandRepliesBtn}
                        >
                            <CornerDownRight size={13} />
                            <span>
                                {t('comments.viewMoreReplies', { count: comment.replies!.length })}
                            </span>
                        </button>
                    ) : (
                        comment.replies!.map((child) => (
                            <CommentThreadNode
                                key={child.uri}
                                comment={child}
                                depth={depth + 1}
                                canReply={canReply}
                                onReplyClick={onReplyClick}
                            />
                        ))
                    )}
                </div>
            )}
        </div>
    );
}

interface CommentsDrawerProps {
    postUri: string;
    postCid: string;
    onClose: () => void;
    onCommentAdded: () => void;
}


export default function CommentsDrawer({
    postUri,
    postCid,
    onClose,
    onCommentAdded,
}: CommentsDrawerProps) {
    const { t } = useI18n();
    const [comments, setComments] = useState<DitsComment[]>([]);
    const [loading, setLoading] = useState(true);
    const [replyText, setReplyText] = useState('');
    const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
    const [sending, setSending] = useState(false);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const session = getSavedSession();

    useEffect(() => {
        getPostComments(postUri)
            .then(setComments)
            .finally(() => setLoading(false));
    }, [postUri]);

    const handleSelectReplyTarget = (target: ReplyTarget) => {
        setReplyingTo(target);
        requestAnimationFrame(() => inputRef.current?.focus());
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!session || !replyText.trim() || sending) return;

        setSending(true);
        try {
            const parentRef = replyingTo
                ? { uri: replyingTo.uri, cid: replyingTo.cid }
                : undefined;

            const created = await postComment(
                session,
                { uri: postUri, cid: postCid },
                replyText,
                parentRef
            );

            const newComment: DitsComment = {
                uri: created.uri,
                cid: created.cid,
                authorName: session.handle,
                authorHandle: session.handle,
                text: replyText.trim(),
                facets: created.facets,
                indexedAt: new Date().toISOString(),
                likeCount: 0,
                replies: [],
            };

            if (replyingTo) {
                setComments((prev) => appendReplyToTree(prev, replyingTo.uri, newComment));
            } else {
                setComments((prev) => [newComment, ...prev]);
            }

            setReplyText('');
            setReplyingTo(null);
            onCommentAdded();
        } catch {
            alert(t('comments.sendError'));
        } finally {
            setSending(false);
        }
    };

    const totalCount = countAllComments(comments);

    return (
        <div className={styles.backdrop} onClick={onClose}>
            <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
                <div className={styles.handleBar} />

                <div className={styles.header}>
                    <span className={styles.title}>{t('comments.title', { count: totalCount })}</span>
                    <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={t('common.close')}>
                        <X size={18} />
                    </button>
                </div>

                <div className={styles.list}>
                    {loading ? (
                        <p className={styles.emptyText}>{t('comments.loading')}</p>
                    ) : comments.length === 0 ? (
                        <p className={styles.emptyText}>{t('comments.empty')}</p>
                    ) : (
                        comments.map((c) => (
                            <CommentThreadNode
                                key={c.uri}
                                comment={c}
                                depth={0}
                                canReply={Boolean(session)}
                                onReplyClick={handleSelectReplyTarget}
                            />
                        ))
                    )}
                </div>

                {session ? (
                    <div className={styles.composerArea}>
                        {replyingTo && (
                            <div className={styles.replyingToBanner}>
                                <span>
                                    {t('comments.replyingTo', { handle: replyingTo.authorHandle })}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setReplyingTo(null)}
                                    className={styles.cancelReplyBtn}
                                    aria-label={t('common.cancel')}
                                >
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        <form onSubmit={handleSend} className={styles.inputBar}>
                            <input
                                ref={inputRef}
                                type="text"
                                placeholder={
                                    replyingTo
                                        ? t('comments.replyPlaceholder', { handle: replyingTo.authorHandle })
                                        : t('comments.placeholder')
                                }
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                maxLength={300}
                                className={styles.input}
                            />
                            <button type="submit" disabled={!replyText.trim() || sending} className={styles.sendBtn}>
                                <Send size={16} />
                            </button>
                        </form>
                    </div>
                ) : (
                    <p className={styles.loginHint}>{t('comments.signInToReply')}</p>
                )}
            </div>
        </div>
    );
}

