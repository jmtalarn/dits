'use client';

import { useState, useRef, useEffect } from 'react';
import { X, ImagePlus, Trash2, Link2 } from 'lucide-react';
import { AtpSessionData } from '@atproto/api';
import { createDitsPost, DitsPost, ComposerLinkPreview, DitsGifItem } from '@/lib/bsky';
import GifPickerModal from './GifPickerModal';


import styles from './ComposerModal.module.css';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface ComposerModalProps {
  session: AtpSessionData;
  onPostCreated: (newPost: DitsPost) => void;
  onClose: () => void;
}

export default function ComposerModal({
  session,
  onPostCreated,
  onClose,
}: ComposerModalProps) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 1. Add altTexts & activeAltIndex state right below `previews`:
  const [altTexts, setAltTexts] = useState<string[]>([]);
  const [activeAltIndex, setActiveAltIndex] = useState<number | null>(null);
  const [linkPreview, setLinkPreview] = useState<ComposerLinkPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dismissedUrl, setDismissedUrl] = useState<string | null>(null);
  const [selectedGif, setSelectedGif] = useState<DitsGifItem | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);


  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // Bluesky posts cannot combine uploaded photos and an external link card
    if (files.length > 0) {
      setLinkPreview(null);
      return;
    }

    const match = text.match(/https?:\/\/[^\s)]+/i);
    const detectedUrl = match?.[0] || null;

    if (!detectedUrl) {
      setLinkPreview(null);
      setDismissedUrl(null);
      return;
    }

    if (detectedUrl === dismissedUrl || detectedUrl === linkPreview?.uri) {
      return;
    }

    const timer = setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const res = await fetch(`/api/link-preview?url=${encodeURIComponent(detectedUrl)}`);
        if (!res.ok) {
          setLinkPreview(null);
          return;
        }
        const data = (await res.json()) as ComposerLinkPreview;
        setLinkPreview(data);
      } catch {
        setLinkPreview(null);
      } finally {
        setLoadingPreview(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [text, files.length, dismissedUrl, linkPreview?.uri]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    const combinedFiles = [...files, ...selected].slice(0, 4);
    const addedCount = combinedFiles.length - files.length;
    setFiles(combinedFiles);
    setPreviews(combinedFiles.map((f) => URL.createObjectURL(f)));
    setAltTexts((prev) => [...prev, ...Array(addedCount).fill('')].slice(0, 4));
  };

  const removeImage = (index: number) => {
    const updatedFiles = files.filter((_, i) => i !== index);
    setFiles(updatedFiles);
    setPreviews(updatedFiles.map((f) => URL.createObjectURL(f)));
    setAltTexts((prev) => prev.filter((_, i) => i !== index));
    if (activeAltIndex === index) setActiveAltIndex(null);
    else if (activeAltIndex !== null && activeAltIndex > index) {
      setActiveAltIndex(activeAltIndex - 1);
    }
  };

  const handleAltChange = (index: number, value: string) => {
    setAltTexts((prev) => prev.map((item, i) => (i === index ? value : item)));
  };


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!text.trim() && files.length === 0 && !selectedGif) || publishing) return;

    setPublishing(true);
    setError(null);

    try {
      const effectiveExternal = selectedGif
        ? {
          uri: selectedGif.fullGifUrl,
          title: selectedGif.title,
          description: `ALT: ${selectedGif.title}`,
          thumb: selectedGif.thumbUrl,
        }
        : linkPreview;

      const newPost = await createDitsPost(session, text, files, altTexts, effectiveExternal);
      onPostCreated(newPost);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('composer.publishError'));
    } finally {
      setPublishing(false);
    }
  };


  const remainingChars = 300 - text.length;

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={t('common.close')}>
            <X size={18} />
          </button>
          <span className={styles.handleTag}>@{session.handle}</span>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={(!text.trim() && files.length === 0) || publishing || remainingChars < 0}
            className={styles.publishBtn}
          >
            {publishing ? t('composer.posting') : t('composer.post')}
          </button>
        </div>

        <textarea
          placeholder={t('composer.placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          autoFocus
          rows={5}
          className={styles.textarea}
        />

        {previews.length > 0 && (
          <>
            <div className={styles.previewGrid}>
              {previews.map((src, idx) => {
                const hasAlt = Boolean(altTexts[idx]?.trim());
                return (
                  <div key={idx} className={styles.previewItem}>
                    <img src={src} alt={altTexts[idx] || t('composer.uploadPreviewAlt')} className={styles.previewImg} />

                    <button
                      type="button"
                      onClick={() => setActiveAltIndex(activeAltIndex === idx ? null : idx)}
                      className={`${styles.altTagBtn} ${hasAlt ? styles.altTagBtnActive : ''}`}
                      aria-label={t('composer.editAlt')}
                    >
                      {hasAlt ? '✓ ALT' : '+ ALT'}
                    </button>

                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className={styles.removeImgBtn}
                      aria-label={t('composer.removeImage')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>

            {activeAltIndex !== null && previews[activeAltIndex] && (
              <div className={styles.altEditorBox}>
                <div className={styles.altEditorHeader}>
                  <span>
                    {t('composer.altEditorTitle', {
                      current: activeAltIndex + 1,
                      total: previews.length,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveAltIndex(null)}
                    className={styles.altDoneBtn}
                  >
                    {t('common.done')}
                  </button>
                </div>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={altTexts[activeAltIndex] || ''}
                  onChange={(e) => handleAltChange(activeAltIndex, e.target.value)}
                  placeholder={t('composer.altPlaceholder')}
                  className={styles.altTextarea}
                  autoFocus
                />
              </div>
            )}
          </>
        )}
        {selectedGif && (
          <div className={styles.linkPreviewCard}>
            <img
              src={selectedGif.previewUrl}
              alt={selectedGif.title}
              className={styles.linkPreviewThumb}
            />
            <button
              type="button"
              onClick={() => setSelectedGif(null)}
              className={styles.removeLinkBtn}
              aria-label={t('composer.removeGif')}
            >
              <X size={14} />
            </button>
          </div>
        )}
        {files.length === 0 && loadingPreview && (
          <div className={styles.linkLoadingBox}>
            <Link2 size={14} />
            <span>{t('composer.loadingLinkPreview')}</span>
          </div>
        )}

        {files.length === 0 && linkPreview && !loadingPreview && (
          <div className={styles.linkPreviewCard}>
            {linkPreview.thumb && (
              <img
                src={linkPreview.thumb}
                alt={linkPreview.title}
                className={styles.linkPreviewThumb}
              />
            )}
            <div className={styles.linkPreviewBody}>
              <span className={styles.linkPreviewDomain}>
                {new URL(linkPreview.uri).hostname.replace(/^www\./, '')}
              </span>
              <strong className={styles.linkPreviewTitle}>{linkPreview.title}</strong>
              {linkPreview.description && (
                <p className={styles.linkPreviewDesc}>{linkPreview.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setDismissedUrl(linkPreview.uri);
                setLinkPreview(null);
              }}
              className={styles.removeLinkBtn}
              aria-label={t('composer.removeLinkPreview')}
            >
              <X size={14} />
            </button>
          </div>
        )}
        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.footer}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={files.length >= 4}
            className={styles.mediaBtn}
          >
            <ImagePlus size={18} />
            <span>{t('composer.addPhotos', { count: files.length, max: 4 })}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGifPicker(true)}
            disabled={files.length > 0 || Boolean(selectedGif)}
            className={styles.mediaBtn}
          >
            <span>{t('composer.addGif')}</span>
          </button>
          <span
            className={styles.charCounter}
            style={{ color: remainingChars < 25 ? '#f87171' : '#71717a' }}
          >
            {remainingChars}
          </span>
        </div>
        {showGifPicker && (
          <GifPickerModal
            onSelect={(gif) => {
              setSelectedGif(gif);
              setLinkPreview(null);
              setShowGifPicker(false);
            }}
            onClose={() => setShowGifPicker(false)}
          />
        )}
      </div>
    </div>
  );
}
