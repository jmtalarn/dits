import { AppBskyFeedDefs, AppBskyRichtextFacet } from '@atproto/api';

export interface DitsQuoteData {
  uri: string;
  cid: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  text: string;
  facets?: AppBskyRichtextFacet.Main[];
  image?: string;
  video?: {
    playlist: string;
    thumbnail?: string;
    alt?: string;
    aspectRatio?: { width: number; height: number };
  };
  isReplyContext?: boolean;
  externalLink?: DitsExternalLink;
}

export interface DitsSlideItem {
  type: 'text' | 'image' | 'video' | 'quote' | 'gif';
  text?: string;
  facets?: AppBskyRichtextFacet.Main[];
  gifUrl?: string;
    image?: {
    fullsize: string;
    alt?: string;
    aspectRatio?: { width: number; height: number };
  };

  video?: {
    playlist: string;
    thumbnail?: string;
    alt?: string;
    aspectRatio?: { width: number; height: number };
  };
  quote?: DitsQuoteData;
}

export interface DitsExternalLink {
  uri: string;
  title: string;
  description: string;
  thumb?: string;
  domain: string;
}

export interface DitsPost {
  uri: string;
  cid: string;
  author: {
    did: string;
    handle: string;
    displayName?: string;
    avatar?: string;
  };
  text: string;
  facets?: AppBskyRichtextFacet.Main[];
  indexedAt: string;
  likeCount: number;
  replyCount: number;
  repostCount: number;
  viewerLikeUri?: string;
  viewerRepostUri?: string;
  viewerBookmarked?: boolean;
  slides: DitsSlideItem[];
  quotePreview?: DitsQuoteData;
  externalLink?: DitsExternalLink;
  threadRootUri?: string;
  repostedBy?: {
    handle: string;
    displayName?: string;
  };

}

export interface DitsComment {
  uri: string;
  cid: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  text: string;
  facets?: AppBskyRichtextFacet.Main[];
  indexedAt: string;
  likeCount: number;
  replies?: DitsComment[]; // <-- Nested sub-replies
}

export interface DitsProfile {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  banner?: string;
  description?: string;
  followersCount: number;
  followsCount: number;
  postsCount: number;
  viewerFollowUri?: string;
  viewerMuted?: boolean;
  viewerBlockingUri?: string;
  viewerBlockedBy?: boolean;
}

export interface DitsFeedGenerator {
  uri: string;
  displayName: string;
  description?: string;
  avatar?: string;
  creatorHandle: string;
}

export type NsfwLabel = 'porn' | 'sexual' | 'nudity' | 'graphic-media' | 'gore';
export type NsfwFilterConfig = Record<NsfwLabel, boolean>;

export interface DitsNotification {
  uri: string;
  cid: string;
  reason: 'like' | 'repost' | 'follow' | 'mention' | 'reply' | 'quote' | 'starterpack-joined' | string;
  reasonSubject?: string;
  isRead: boolean;
  indexedAt: string;
  author: {
    did: string;
    handle: string;
    displayName?: string;
    avatar?: string;
  };
  recordText?: string;
}

export interface DitsActorSearchResult {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  description?: string;
}

export interface BookmarkItemResponse {
  createdAt: string;
  item: AppBskyFeedDefs.PostView | { $type: string };
}

export interface GetBookmarksResponse {
  bookmarks: BookmarkItemResponse[];
  cursor?: string;
}
export interface ComposerLinkPreview {
  uri: string;
  title: string;
  description: string;
  thumb?: string;
}

export interface DitsGifItem {
  id: string;
  title: string;
  previewUrl: string; // Small MP4/GIF for fast grid scrolling
  fullGifUrl: string; // Direct .gif URL for Bluesky external embed
  thumbUrl: string;   // Static JPEG/PNG frame for Bluesky embed thumb
  width: number;
  height: number;
}

export interface ModeratedAccount {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  blockUri?: string; // Present for blocked accounts (needed to unblock via deleteRecord)
}
