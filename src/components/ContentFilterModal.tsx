'use client';

import { useState, useEffect } from 'react';
import { X, Plus, Upload, Download, ExternalLink } from 'lucide-react';
import { AtpSessionData } from '@atproto/api';
import {
  NSFW_LABEL_OPTIONS,
  NsfwLabel,
  NsfwFilterConfig,
  getNsfwFilterConfig,
  setNsfwFilterConfig,
  getHideReposts,
  setHideReposts,
  getMutedWords,
  setMutedWords,
  ModeratedAccount,
  getMutedActors,
  getBlockedActors,
  toggleMuteActor,
  toggleBlockActor,
  exportAsBskyModList,
  importBskyModList,
} from '@/lib/bsky';
import styles from './ContentFilterModal.module.css';
import { useI18n } from '@/lib/i18n/I18nProvider';

interface ContentFilterModalProps {
  session?: AtpSessionData | null;
  onClose: () => void;
}

export default function ContentFilterModal({ session, onClose }: ContentFilterModalProps) {
  const { t, localeSetting, setLocale } = useI18n();
  const [config, setConfig] = useState<NsfwFilterConfig>(() => getNsfwFilterConfig());
  const [hideReposts, setHideRepostsState] = useState<boolean>(() => getHideReposts());
  const [mutedWords, setMutedWordsState] = useState<string[]>(() => getMutedWords());
  const [wordInput, setWordInput] = useState('');
  const [accountTab, setAccountTab] = useState<'muted' | 'blocked'>('muted');
  const [mutedAccounts, setMutedAccounts] = useState<ModeratedAccount[]>([]);
  const [blockedAccounts, setBlockedAccounts] = useState<ModeratedAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [exportedListUrl, setExportedListUrl] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [modMessage, setModMessage] = useState<string | null>(null);
  const loadModeratedAccounts = async () => {
    if (!session) return;
    setLoadingAccounts(true);
    try {
      const [mutes, blocks] = await Promise.all([
        getMutedActors(session),
        getBlockedActors(session),
      ]);
      setMutedAccounts(mutes);
      setBlockedAccounts(blocks);
    } catch {
      // Ignore network errors silently
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    loadModeratedAccounts();
  }, [session]);
  const handleUnmute = async (did: string) => {
    if (!session) return;
    await toggleMuteActor(session, did, true);
    setMutedAccounts((prev) => prev.filter((a) => a.did !== did));
  };

  const handleUnblock = async (acc: ModeratedAccount) => {
    if (!session || !acc.blockUri) return;
    await toggleBlockActor(session, acc.did, acc.blockUri);
    setBlockedAccounts((prev) => prev.filter((a) => a.did !== acc.did));
  };

  const handleExportList = async () => {
    if (!session || exporting) return;
    const targetList = accountTab === 'muted' ? mutedAccounts : blockedAccounts;
    if (targetList.length === 0) return;

    setExporting(true);
    setModMessage(null);
    setExportedListUrl(null);
    try {
      const label = accountTab === 'muted' ? 'Dits Muted Accounts' : 'Dits Blocked Accounts';
      const result = await exportAsBskyModList(session, label, targetList);
      setExportedListUrl(result.webUrl);
      setModMessage(t('contentFilter.exportSuccess'));
    } catch (err) {
      setModMessage(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleImportList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !importUrl.trim() || importing) return;

    setImporting(true);
    setModMessage(null);
    try {
      const action = accountTab === 'muted' ? 'mute' : 'block';
      const count = await importBskyModList(session, importUrl, action);
      setImportUrl('');
      setModMessage(t('contentFilter.importSuccess', { count }));
      await loadModeratedAccounts();
    } catch (err) {
      setModMessage(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleToggle = (id: NsfwLabel) => {
    const updated: NsfwFilterConfig = {
      ...config,
      [id]: !config[id],
    };
    setConfig(updated);
    setNsfwFilterConfig(updated);
  };

  const handleToggleReposts = () => {
    const next = !hideReposts;
    setHideRepostsState(next);
    setHideReposts(next);
  };

  const handleAddMutedWord = () => {
    const cleaned = wordInput.trim().toLowerCase();
    if (!cleaned) return;
    if (!mutedWords.includes(cleaned)) {
      const updated = [...mutedWords, cleaned];
      setMutedWordsState(updated);
      setMutedWords(updated);
    }
    setWordInput('');
  };

  const handleRemoveMutedWord = (word: string) => {
    const updated = mutedWords.filter((w) => w !== word);
    setMutedWordsState(updated);
    setMutedWords(updated);
  };

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.title}>{t('contentFilter.title')}</span>
          <button type="button" onClick={onClose} className={styles.closeBtn} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <p className={styles.subtitle}>
          {t('contentFilter.subtitle')}
        </p>

        <div className={styles.list}>
          <div className={styles.sectionCard}>
            {NSFW_LABEL_OPTIONS.map((item) => {
              const isHidden = config[item.id];
              return (
                <div key={item.id} className={styles.row}>
                  <div className={styles.rowMeta}>
                    <span className={styles.rowTitle}>{item.label}</span>
                    <span className={styles.rowDesc}>{item.description}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(item.id)}
                    className={isHidden ? styles.toggleBtn : styles.toggleBtnOff}
                  >
                    {isHidden ? t('contentFilter.hidden') : t('contentFilter.shown')}
                  </button>
                </div>
              );
            })}

            <div className={styles.row}>
              <div className={styles.rowMeta}>
                <span className={styles.rowTitle}>{t('contentFilter.repostsTitle')}</span>
                <span className={styles.rowDesc}>
                  {t('contentFilter.repostsDesc')}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleReposts}
                className={hideReposts ? styles.toggleBtn : styles.toggleBtnOff}
              >
                {hideReposts ? t('contentFilter.hidden') : t('contentFilter.shown')}
              </button>
            </div>
            
          </div>
          {/* Muted Words & Phrases Section */}
          <div className={styles.sectionCard}>
            <div className={styles.mutedSection}>
              <div className={styles.rowMeta}>
                <span className={styles.rowTitle}>{t('contentFilter.mutedTitle')}</span>
                <span className={styles.rowDesc}>
                  {t('contentFilter.mutedDesc')}
                </span>
              </div>

              <form
                className={styles.mutedForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddMutedWord();
                }}
              >
                <input
                  type="text"
                  value={wordInput}
                  onChange={(e) => setWordInput(e.target.value)}
                  placeholder={t('contentFilter.mutedPlaceholder')}
                  className={styles.mutedInput}
                />
                <button
                  type="submit"
                  disabled={!wordInput.trim()}
                  className={styles.mutedAddBtn}
                  aria-label={t('contentFilter.addMutedWord')}
                >
                  <Plus size={16} />
                  <span>{t('common.add')}</span>
                </button>
              </form>

              {mutedWords.length > 0 && (
                <div className={styles.chipList}>
                  {mutedWords.map((word) => (
                    <span key={word} className={styles.chip}>
                      <span>{word}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveMutedWord(word)}
                        className={styles.chipRemoveBtn}
                        aria-label={t('contentFilter.removeWord', { word })}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className={styles.sectionCard}>
            {session && (
              <div className={styles.mutedSection}>
                <div className={styles.rowMeta}>
                  <span className={styles.rowTitle}>{t('contentFilter.accountsTitle')}</span>
                  <span className={styles.rowDesc}>{t('contentFilter.accountsDesc')}</span>
                </div>

                {/* Tabs: Muted vs Blocked */}
                <div className={styles.tabRow}>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountTab('muted');
                      setExportedListUrl(null);
                      setModMessage(null);
                    }}
                    className={accountTab === 'muted' ? styles.tabBtnActive : styles.tabBtn}
                  >
                    {t('contentFilter.mutedTab')} ({mutedAccounts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountTab('blocked');
                      setExportedListUrl(null);
                      setModMessage(null);
                    }}
                    className={accountTab === 'blocked' ? styles.tabBtnActive : styles.tabBtn}
                  >
                    {t('contentFilter.blockedTab')} ({blockedAccounts.length})
                  </button>
                </div>

                {/* Account List */}
                <div className={styles.accountList}>
                  {loadingAccounts ? (
                    <p className={styles.emptyAccounts}>{t('contentFilter.loadingAccounts')}</p>
                  ) : (accountTab === 'muted' ? mutedAccounts : blockedAccounts).length === 0 ? (
                    <p className={styles.emptyAccounts}>
                      {accountTab === 'muted'
                        ? t('contentFilter.noMutedAccounts')
                        : t('contentFilter.noBlockedAccounts')}
                    </p>
                  ) : (
                    (accountTab === 'muted' ? mutedAccounts : blockedAccounts).map((acc) => (
                      <div key={acc.did} className={styles.accountRow}>
                        <div className={styles.accountInfo}>
                          {acc.avatar && (
                            <img src={acc.avatar} alt="" className={styles.accountAvatar} />
                          )}
                          <div className={styles.accountText}>
                            <span className={styles.accountName}>
                              {acc.displayName || acc.handle}
                            </span>
                            <span className={styles.accountHandle}>@{acc.handle}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            accountTab === 'muted' ? handleUnmute(acc.did) : handleUnblock(acc)
                          }
                          className={styles.undoActionBtn}
                        >
                          {accountTab === 'muted'
                            ? t('contentFilter.unmuteBtn')
                            : t('contentFilter.unblockBtn')}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Export to Bluesky Moderation List */}
                <button
                  type="button"
                  onClick={handleExportList}
                  disabled={
                    exporting ||
                    (accountTab === 'muted' ? mutedAccounts : blockedAccounts).length === 0
                  }
                  className={styles.exportListBtn}
                >
                  <Upload size={15} />
                  <span>
                    {exporting
                      ? t('contentFilter.exportingList')
                      : t('contentFilter.exportListBtn')}
                  </span>
                </button>

                {/* Import from Bluesky Moderation List URL */}
                <form className={styles.mutedForm} onSubmit={handleImportList}>
                  <input
                    type="text"
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    placeholder={t('contentFilter.importPlaceholder')}
                    className={styles.mutedInput}
                  />
                  <button
                    type="submit"
                    disabled={!importUrl.trim() || importing}
                    className={styles.mutedAddBtn}
                  >
                    <Download size={15} />
                    <span>
                      {importing
                        ? t('contentFilter.importingList')
                        : t('contentFilter.importListBtn')}
                    </span>
                  </button>
                </form>

                {modMessage && (
                  <div className={styles.modStatusRow}>
                    <span>{modMessage}</span>
                    {exportedListUrl && (
                      <a
                        href={exportedListUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.exportedLink}
                      >
                        <span>{t('contentFilter.openListLink')}</span>
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
