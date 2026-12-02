'use client';

import { useState, useEffect } from 'react';
import { X, Search } from 'lucide-react';
import { DitsGifItem } from '@/lib/bsky/types';
import styles from './GifPickerModal.module.css';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface GifPickerModalProps {
  onSelect: (gif: DitsGifItem) => void;
  onClose: () => void;
}

export default function GifPickerModal({ onSelect, onClose }: GifPickerModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<DitsGifItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/gifs?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setGifs(data.results || []);
      } catch {
        setGifs([]);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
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
