'use client';

import { User, LogOut, Shield, Globe, Bookmark } from 'lucide-react';
import { AtpSessionData } from '@atproto/api';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import styles from './AccountMenu.module.css';

interface AccountMenuProps {
    session: AtpSessionData;
    myAvatar?: string;
    isOpen: boolean;
    onToggle: () => void;
    onOpenProfile: () => void;
    onOpenBookmarks: () => void;
    onOpenLanguage: () => void;
    onOpenFilters: () => void;
    onLogout: () => void;
}

export default function AccountMenu({
    session,
    myAvatar,
    isOpen,
    onToggle,
    onOpenProfile,
    onOpenBookmarks,
    onOpenLanguage,
    onOpenFilters,
    onLogout,
}: AccountMenuProps) {
    const { t, localeSetting } = useI18n();

    return (
        <div className={styles.profileMenuWrapper}>
            <button
                type="button"
                onClick={onToggle}
                className={styles.avatarBtn}
                aria-label={t('feed.accountMenu')}
            >
                {myAvatar ? (
                    <img src={myAvatar} alt={session.handle} className={styles.navAvatarImg} />
                ) : (
                    <User size={18} />
                )}
            </button>

            {isOpen && (
                <div className={styles.dropdownMenu}>
                    <div className={styles.dropdownHeader}>@{session.handle}</div>
                    <button type="button" onClick={onOpenProfile} className={styles.dropdownItem}>
                        <User size={15} />
                        <span>{t('feed.myProfile')}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onOpenBookmarks}
                        className={styles.dropdownItem}
                    >
                        <Bookmark size={16} />
                        <span>{t('feed.bookmarks')}</span>
                    </button>
                    <button type="button" onClick={onOpenLanguage} className={styles.dropdownItem}>
                        <Globe size={16} />
                        <span>
                            {t('language.title')}:{' '}
                            <strong>
                                {localeSetting === 'auto'
                                    ? t('language.auto')
                                    : SUPPORTED_LANGUAGES.find((l) => l.code === localeSetting)?.nativeName}
                            </strong>
                        </span>
                    </button>
                    <button type="button" onClick={onOpenFilters} className={styles.dropdownItem}>
                        <Shield size={15} />
                        <span>{t('feed.contentFilters')}</span>
                    </button>
                    <button type="button" onClick={onLogout} className={styles.dropdownItemDanger}>
                        <LogOut size={15} />
                        <span>{t('feed.signOut')}</span>
                    </button>
                </div>
            )}
        </div>
    );
}
