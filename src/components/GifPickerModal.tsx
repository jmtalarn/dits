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
  const giphyKey = process.env.NEXT_PUBLIC_GIPHY_API_KEY;
  if (!giphyKey) return [];

  const path = q ? '/v1/gifs/search' : '/v1/gifs/trending';
  const url = new URL(`https://api.giphy.com${path}`);
  url.searchParams.set('api_key', giphyKey);
  url.searchParams.set('limit', '24');
  url.searchParams.set('rating', 'pg-13');
  if (q) url.searchParams.set('q', q);

  const res = await fetch(url.toString());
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
