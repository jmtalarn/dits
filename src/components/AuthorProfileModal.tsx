'use client';

import { useEffect, useState, useRef } from 'react';
import { X, Play, ArrowLeft, MoreHorizontal, VolumeX, Volume2, Ban } from 'lucide-react';
import {
    getActorProfile,
    toggleFollowActor,
    getSavedSession,
    DitsProfile,
    DitsPost,
    toggleMuteActor,
    toggleBlockActor,
} from '@/lib/bsky';
import PostSlide from './PostSlide';
import { DitsMiniSpinner } from './DitsLoader';
import styles from './AuthorProfileModal.module.css';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface AuthorProfileModalProps {
    actor: string;
    onClose: () => void;
}

export default function AuthorProfileModal({ actor, onClose }: AuthorProfileModalProps) {
    const { t } = useI18n();
    const [profile, setProfile] = useState<DitsProfile | null>(null);
    const [posts, setPosts] = useState<DitsPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [followUri, setFollowUri] = useState<string | undefined>(undefined);
    const [followersCount, setFollowersCount] = useState(0);
    const [selectedPostIndex, setSelectedPostIndex] = useState<number | null>(null);
    const [isMuted, setIsMuted] = useState(false);
    const [blockUri, setBlockUri] = useState<string | undefined>(undefined);
    const [actionPending, setActionPending] = useState(false);
    const [showActionsMenu, setShowActionsMenu] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);

    const feedScrollRef = useRef<HTMLDivElement | null>(null);
    const session = getSavedSession();
    useEffect(() => {
        if (!showActionsMenu) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setShowActionsMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showActionsMenu]);

    useEffect(() => {
        if (!actor) return;
        let cancelled = false;

        // Only clear posts if switching to a DIFFERENT actor
        setLoading(true);

        getActorProfile(actor, session)
            .then(({ profile: nextProfile, posts: nextPosts }) => {
                if (cancelled) return;
                setProfile(nextProfile);
                setPosts(nextPosts);
                setFollowUri(nextProfile.viewerFollowUri);
                setFollowersCount(nextProfile.followersCount);
                setIsMuted(Boolean(nextProfile.viewerMuted));
                setBlockUri(nextProfile.viewerBlockingUri);
            })
            .catch((err) => {
                if (!cancelled) console.error('Failed to load profile:', err);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [actor, session?.did]); // Depend on session?.did (primitive string), NOT the whole session object!

    // Jump straight to the tapped post once the full-screen feed opens
    useEffect(() => {
        if (selectedPostIndex !== null && feedScrollRef.current) {
            const slideHeight = feedScrollRef.current.clientHeight;
            feedScrollRef.current.scrollTo({
                top: selectedPostIndex * slideHeight,
                behavior: 'instant' as ScrollBehavior,
            });
        }
    }, [selectedPostIndex]);

    const handleToggleFollow = async () => {
        if (!session || !profile) return alert(t('authorProfile.signInToFollow'));

        const prevUri = followUri;
        const prevCount = followersCount;
        const isFollowing = Boolean(prevUri);

        setFollowUri(isFollowing ? undefined : 'pending');
        setFollowersCount(isFollowing ? Math.max(0, prevCount - 1) : prevCount + 1);

        try {
            const newUri = await toggleFollowActor(
                session,
                profile.did,
                prevUri === 'pending' ? undefined : prevUri
            );
            setFollowUri(newUri);
        } catch {
            setFollowUri(prevUri);
            setFollowersCount(prevCount);
        }
    };
    const handleToggleMute = async () => {
        const session = getSavedSession();
        if (!session) return alert(t('authorProfile.signInToManage'));
        if (!profile) return;
        if (actionPending) return;

        const prevMuted = isMuted;
        setIsMuted(!prevMuted);
        setActionPending(true);

        try {
            const nextMuted = await toggleMuteActor(session, profile.did, prevMuted);
            setIsMuted(nextMuted);
            if (nextMuted) {
                window.dispatchEvent(
                    new CustomEvent('dits:actor-restricted', { detail: { did: profile.did } })
                );
            }
        } catch {
            setIsMuted(prevMuted);
        } finally {
            setActionPending(false);
        }
    };

    const handleToggleBlock = async () => {
        if (!session) return alert(t('authorProfile.signInToManage'));
        if (!profile || actionPending) return;

        if (!blockUri && !window.confirm(t('authorProfile.confirmBlock', { handle: profile.handle }))) {
            return;
        }

        const prevBlockUri = blockUri;
        const wasFollowing = Boolean(followUri);
        setBlockUri(prevBlockUri ? undefined : 'pending');
        setActionPending(true);

        try {
            const nextUri = await toggleBlockActor(
                session,
                profile.did,
                prevBlockUri === 'pending' ? undefined : prevBlockUri
            );
            setBlockUri(nextUri);
            if (nextUri) {
                window.dispatchEvent(
                    new CustomEvent('dits:actor-restricted', { detail: { did: profile.did } })
                );
            }
            // Bluesky automatically removes follow relationships upon blocking
            if (nextUri && wasFollowing) {
                setFollowUri(undefined);
                setFollowersCount((c) => Math.max(0, c - 1));
            }
        } catch {
            setBlockUri(prevBlockUri);
        } finally {
            setActionPending(false);
        }
    };

    return (
        <div className={styles.backdrop} onClick={onClose}>
            <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={t('common.close')}>
                    <X size={18} />
                </button>

                {loading || !profile ? (
                    <div className={styles.loadingState}>
                        <DitsMiniSpinner />
                    </div>
                ) : (
                    <div className={styles.scrollBody}>
                        <div className={styles.banner}>
                            {profile.banner && <img src={profile.banner} alt="" className={styles.bannerImg} />}
                        </div>

                        <div className={styles.profileHeader}>
                            {profile.avatar && (
                                <img src={profile.avatar} alt={profile.handle} className={styles.avatar} />
                            )}

                            {session && session.did !== profile.did && (
                                <div className={styles.profileActionsRow}>
                                    {!blockUri && !profile.viewerBlockedBy && (
                                        <button
                                            type="button"
                                            onClick={handleToggleFollow}
                                            className={followUri ? styles.followingBtn : styles.followBtn}
                                        >
                                            {followUri ? t('authorProfile.following') : t('authorProfile.follow')}
                                        </button>
                                    )}

                                    {blockUri && (
                                        <button
                                            type="button"
                                            onClick={handleToggleBlock}
                                            disabled={actionPending}
                                            className={styles.blockedPillButton}
                                        >
                                            <Ban size={15} />
                                            <span>{t('authorProfile.blockedBadge')}</span>
                                        </button>
                                    )}

                                    <div ref={menuRef} className={styles.moreMenuWrapper}>
                                        <button
                                            type="button"
                                            onClick={() => setShowActionsMenu((prev) => !prev)}
                                            className={styles.moreButton}
                                            aria-label={t('authorProfile.moreActions')}
                                            aria-expanded={showActionsMenu}
                                        >
                                            <MoreHorizontal size={18} />
                                        </button>

                                        {showActionsMenu && (
                                            <div className={styles.moreDropdown} role="menu">
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    disabled={actionPending}
                                                    onClick={() => {
                                                        setShowActionsMenu(false);
                                                        handleToggleMute();
                                                    }}
                                                    className={styles.dropdownItem}
                                                >
                                                    {isMuted ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                                    <span>
                                                        {isMuted
                                                            ? t('authorProfile.unmuteAccount')
                                                            : t('authorProfile.muteAccount')}
                                                    </span>
                                                </button>

                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    disabled={actionPending}
                                                    onClick={() => {
                                                        setShowActionsMenu(false);
                                                        handleToggleBlock();
                                                    }}
                                                    className={`${styles.dropdownItem} ${styles.dropdownItemDanger}`}
                                                >
                                                    <Ban size={16} />
                                                    <span>
                                                        {blockUri
                                                            ? t('authorProfile.unblockAccount')
                                                            : t('authorProfile.blockAccount')}
                                                    </span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className={styles.bioSection}>
                            <h2 className={styles.displayName}>{profile.displayName || profile.handle}</h2>
                            <div className={styles.handleRow}>
                                <span className={styles.handle}>@{profile.handle}</span>

                                {isMuted && (
                                    <span className={styles.statusNotice}>
                                        <VolumeX size={12} />
                                        <span>{t('authorProfile.mutedBadge')}</span>
                                    </span>
                                )}

                                {profile.viewerBlockedBy && (
                                    <span className={styles.statusNoticeDanger}>
                                        <Ban size={12} />
                                        <span>{t('authorProfile.blockedByNotice')}</span>
                                    </span>
                                )}
                            </div>

                            {profile.description && <p className={styles.bio}>{profile.description}</p>}

                            <div className={styles.statsRow}>
                                <span>
                                    <strong>{followersCount.toLocaleString()}</strong> {t('authorProfile.followers')}
                                </span>
                                <span>
                                    <strong>{profile.followsCount.toLocaleString()}</strong> {t('authorProfile.followingCount')}
                                </span>
                                <span>
                                    <strong>{profile.postsCount.toLocaleString()}</strong> {t('authorProfile.posts')}
                                </span>
                            </div>
                        </div>

                        {/* Tappable 3-Column Visual Grid */}
                        <div className={styles.grid}>
                            {posts.map((p, idx) => {
                                const firstSlide = p.slides.at(0);
                                const isImage = firstSlide?.type === 'image' && firstSlide.image;
                                const isVideo = firstSlide?.type === 'video' && firstSlide.video;

                                return (
                                    <button
                                        key={p.uri}
                                        type="button"
                                        onClick={() => setSelectedPostIndex(idx)}
                                        className={styles.gridCell}
                                    >
                                        {isImage && (
                                            <img src={firstSlide.image!.fullsize} alt="" className={styles.gridImg} />
                                        )}
                                        {isVideo && (
                                            <>
                                                {firstSlide.video!.thumbnail && (
                                                    <img src={firstSlide.video!.thumbnail} alt="" className={styles.gridImg} />
                                                )}
                                                <span className={styles.videoBadge}>
                                                    <Play size={14} fill="currentColor" />
                                                </span>
                                            </>
                                        )}
                                        {!isImage && !isVideo && (
                                            <div className={styles.gridTextCard}>
                                                <p>{p.text || firstSlide?.quote?.text || t('common.post')}</p>
                                            </div>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Full-Screen Creator Feed starting at the tapped post */}
            {selectedPostIndex !== null && profile && (
                <div className={styles.authorFeedOverlay} onClick={(e) => e.stopPropagation()}>
                    <header className={styles.authorFeedHeader}>
                        <button
                            type="button"
                            onClick={() => setSelectedPostIndex(null)}
                            className={styles.authorFeedBackBtn}
                            aria-label={t('authorProfile.backToProfile')}
                        >
                            <ArrowLeft size={18} />
                        </button>
                        <span className={styles.authorFeedPill}>@{profile.handle}</span>
                        <button
                            type="button"
                            onClick={onClose}
                            className={styles.authorFeedBackBtn}
                            aria-label={t('authorProfile.closeProfile')}
                        >
                            <X size={18} />
                        </button>
                    </header>

                    <div ref={feedScrollRef} className={styles.authorFeedScroll}>
                        {posts.map((post) => (
                            <PostSlide key={post.uri} post={post} />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
