'use client';

import { useState, useEffect } from 'react';
import { X, Search } from 'lucide-react';
import { DitsGifItem } from '@/lib/bsky';
import styles from './GifPickerModal.module.css';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface GifPickerModalProps {
  onSelect: (gif: DitsGifItem) => void;
  onClose: () => void;
}

async function fetchClientGifs(query: string): Promise<DitsGifItem[]> {
  const q = query.trim();
  const tenorKey = process.env.NEXT_PUBLIC_TENOR_API_KEY;
  const giphyKey = process.env.NEXT_PUBLIC_GIPHY_API_KEY;

  if (tenorKey) {
    const endpoint = q
      ? `https://googleapis.com{encodeURIComponent(q)}&key=${tenorKey}&client_key=dits_bsky&limit=24&media_filter=gif,tinygif,jpg`
      : `https://googleapis.com{tenorKey}&client_key=dits_bsky&limit=24&media_filter=gif,tinygif,jpg`;

    const res = await fetch(endpoint);
    if (!res.ok) return [];
    const data = await res.json();

    return (data.results || []).map((item: any) => {
      const gif = item.media_formats?.gif;
      const tiny = item.media_formats?.tinygif || gif;
      const jpg = item.media_formats?.jpg || tiny;
      return {
        id: item.id,
        title: item.content_description || item.title || 'GIF',
        previewUrl: tiny?.url || '',
        fullGifUrl: gif?.url || '',
        thumbUrl: jpg?.url || '',
        width: gif?.dims?.[0] || 320,
        height: gif?.dims?.[1] || 240,
      };
    });
  }

  if (giphyKey) {
    const endpoint = q
      ? `https://giphy.com{giphyKey}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
      : `https://giphy.com{giphyKey}&limit=24&rating=pg-13`;

    const res = await fetch(endpoint);
    if (!res.ok) return [];
    const data = await res.json();

    return (data.data || []).map((item: any) => ({
      id: item.id,
      title: item.title || 'GIF',
      previewUrl: item.images?.fixed_width?.url || item.images?.original?.url || '',
      fullGifUrl: item.images?.original?.url || '',
      thumbUrl: item.images?.original_still?.url || '',
      width: Number(item.images?.original?.width) || 320,
      height: Number(item.images?.original?.height) || 240,
    }));
  }

  return [];
}

export default function GifPickerModal({ onSelect, onClose }: GifPickerModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<DitsGifItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const items = await fetchClientGifs(query);
        if (!cancelled) setGifs(items);
      } catch {
        if (!cancelled) setGifs([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.title}>{t('common.gif')}</span>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className={styles.searchBox}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('composer.searchGifsPlaceholder')}
            className={styles.searchInput}
            autoFocus
          />
        </div>

        <div className={styles.grid}>
          {loading ? (
            <p className={styles.emptyText}>{t('composer.loadingGifs')}</p>
          ) : gifs.length === 0 ? (
            <p className={styles.emptyText}>{t('composer.noGifsFound')}</p>
          ) : (
            gifs.map((gif) => (
              <button
                key={gif.id}
                type="button"
                onClick={() => onSelect(gif)}
                className={styles.gifBtn}
                title={gif.title}
              >
                <img src={gif.previewUrl} alt={gif.title} className={styles.gifImg} loading="lazy" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
