'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { X, Bookmark } from 'lucide-react';
import { DitsPost, getBookmarksFeed, getSavedSession } from '@/lib/bsky';
import { useI18n } from '@/lib/i18n/I18nProvider';
import PostSlide from './PostSlide';
import styles from './BookmarksModal.module.css';

interface BookmarksModalProps {
  onClose: () => void;
}

export default function BookmarksModal({ onClose }: BookmarksModalProps) {
  const { t } = useI18n();
  const [posts, setPosts] = useState<DitsPost[]>([]);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const feedRef = useRef<HTMLDivElement | null>(null);

  const loadBookmarks = useCallback(async (nextCursor?: string) => {
    const session = getSavedSession();
    if (!session) {
      setLoading(false);
      return;
    }

    const isInitial = !nextCursor;
    if (isInitial) setLoading(true);
    else setLoadingMore(true);

    try {
      const res = await getBookmarksFeed(session, nextCursor, 25);
      setPosts((prev) => (isInitial ? res.posts : [...prev, ...res.posts]));
      setCursor(res.cursor);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Infinite scroll when nearing the bottom of the snap feed
  const handleScroll = () => {
    const el = feedRef.current;
    if (!el || loadingMore || !cursor) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - el.clientHeight * 1.5) {
      loadBookmarks(cursor);
    }
  };

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={t('bookmarks.title')}>
      <header className={styles.topBar}>
        <div className={styles.titleGroup}>
          <Bookmark size={18} />
          <h2 className={styles.title}>{t('bookmarks.title')}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={styles.closeButton}
          aria-label={t('bookmarks.backToFeed')}
        >
          <X size={20} />
        </button>
      </header>

      {loading ? (
        <div className={styles.centeredState}>{t('common.loading')}</div>
      ) : error ? (
        <div className={styles.centeredState}>{t('bookmarks.loadError')}</div>
      ) : posts.length === 0 ? (
        <div className={styles.centeredState}>{t('bookmarks.empty')}</div>
      ) : (
        <div ref={feedRef} onScroll={handleScroll} className={styles.snapFeed}>
          {posts.map((post) => (
            <PostSlide key={post.uri} post={post} />
          ))}
          {loadingMore && (
            <div className={styles.loadingMore}>{t('loader.loadingMore')}</div>
          )}
        </div>
      )}
    </div>
  );
}
