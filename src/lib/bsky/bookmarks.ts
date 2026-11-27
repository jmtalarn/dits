import { AppBskyFeedDefs, AtpSessionData } from "@atproto/api";
import { authorizedFetch, BSKY_PDS_HOST } from "./auth";
import { DitsPost, GetBookmarksResponse } from "./types";
import { parseFeedItems } from "./parser";


export async function toggleBookmark(
  session: AtpSessionData,
  uri: string,
  cid: string,
  isCurrentlyBookmarked: boolean
): Promise<boolean> {
  if (isCurrentlyBookmarked) {
    const res = await authorizedFetch(
      `${BSKY_PDS_HOST}/xrpc/app.bsky.bookmark.deleteBookmark`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uri }),
      },
      session
    );
    if (!res.ok) throw new Error('Failed to remove bookmark');
    return false;
  }

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/app.bsky.bookmark.createBookmark`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uri, cid }),
    },
    session
  );
  if (!res.ok) throw new Error('Failed to add bookmark');
  return true;
}

export async function getBookmarksFeed(
  session: AtpSessionData,
  cursor?: string,
  limit = 25
): Promise<{ posts: DitsPost[]; cursor?: string }> {
  const url = new URL(`${BSKY_PDS_HOST}/xrpc/app.bsky.bookmark.getBookmarks`);
  url.searchParams.set('limit', String(limit));
  if (cursor) url.searchParams.set('cursor', cursor);

  const res = await authorizedFetch(url.toString(), { method: 'GET' }, session);
  if (!res.ok) throw new Error('Failed to fetch bookmarks');

  const data = (await res.json()) as GetBookmarksResponse;

  const feedItems: AppBskyFeedDefs.FeedViewPost[] = data.bookmarks
    .map((b) => b.item)
    .filter((item): item is AppBskyFeedDefs.PostView => 'uri' in item && 'cid' in item)
    .map((post) => ({ post }));

  // Pass ignoreGlobalSeen: true so bookmarked posts aren't filtered out by session deduplication
  const posts = parseFeedItems(feedItems, {
    mode: 'custom',
    ignoreGlobalSeen: true,
  });

  return {
    posts,
    cursor: data.cursor,
  };
}
