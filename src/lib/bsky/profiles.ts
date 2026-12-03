import { AppBskyFeedDefs, AtpSessionData } from '@atproto/api';
import { authorizedFetch, BSKY_PDS_HOST, BSKY_PUBLIC_API } from './auth';
import { parseFeedItems } from './parser';
import { DitsPost, DitsProfile, ModeratedAccount } from './types';

export async function getActorProfile(
    actor: string,
    session?: AtpSessionData | null
): Promise<{ profile: DitsProfile; posts: DitsPost[] }> {
    const cleanActor = decodeURIComponent(actor).replace(/^@/, '').trim();
    const host = session ? BSKY_PDS_HOST : BSKY_PUBLIC_API;
    const headers = { Accept: 'application/json' };

    const profileUrl = new URL('/xrpc/app.bsky.actor.getProfile', host);
    profileUrl.searchParams.set('actor', cleanActor);

    const feedUrl = new URL('/xrpc/app.bsky.feed.getAuthorFeed', host);
    feedUrl.searchParams.set('actor', cleanActor);
    feedUrl.searchParams.set('filter', 'posts_and_author_threads');
    feedUrl.searchParams.set('limit', '30');

    const [profileRes, feedRes] = await Promise.all([
        authorizedFetch(profileUrl.toString(), { headers }, session),
        authorizedFetch(feedUrl.toString(), { headers }, session),
    ]);

    if (!profileRes.ok) throw new Error('Could not load profile');
    const p = await profileRes.json();
    const isBlocked = Boolean(p.viewer?.blocking || p.viewer?.blockedBy);

    let feedData: { feed?: unknown[] } = { feed: [] };
    if (!isBlocked) {
        if (feedRes.ok) {
            feedData = await feedRes.json();
        } else {
            // Fallback to public AppView if PDS proxy rejects getAuthorFeed
            const publicFeedUrl = new URL('/xrpc/app.bsky.feed.getAuthorFeed', BSKY_PUBLIC_API);
            publicFeedUrl.searchParams.set('actor', p.did || cleanActor);
            publicFeedUrl.searchParams.set('filter', 'posts_and_author_threads');
            publicFeedUrl.searchParams.set('limit', '30');
            const fallbackRes = await fetch(publicFeedUrl.toString(), { headers });
            if (fallbackRes.ok) {
                feedData = await fallbackRes.json();
            }
        }
    }
    return {
        profile: {
            did: p.did,
            handle: p.handle,
            displayName: p.displayName,
            avatar: p.avatar,
            banner: p.banner,
            description: p.description,
            followersCount: p.followersCount || 0,
            followsCount: p.followsCount || 0,
            postsCount: p.postsCount || 0,
            viewerFollowUri: p.viewer?.following,
            viewerMuted: Boolean(p.viewer?.muted),
            viewerBlockingUri: p.viewer?.blocking,
            viewerBlockedBy: Boolean(p.viewer?.blockedBy),
        },
        posts: parseFeedItems(
            (feedData.feed || []) as AppBskyFeedDefs.FeedViewPost[]
            , {
                ignoreGlobalSeen: true,
                includeMuted: true,
            }
        ),
    };
}


export async function toggleFollowActor(
    session: AtpSessionData,
    targetDid: string,
    existingFollowUri?: string
): Promise<string | undefined> {
    if (existingFollowUri) {
        const rkey = existingFollowUri.split('/').pop();
        const res = await authorizedFetch(
            `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.deleteRecord`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ repo: session.did, collection: 'app.bsky.graph.follow', rkey }),
            },
            session
        );
        if (!res.ok) throw new Error('Failed to unfollow');
        return undefined;
    }

    const res = await authorizedFetch(
        `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                repo: session.did,
                collection: 'app.bsky.graph.follow',
                record: {
                    $type: 'app.bsky.graph.follow',
                    subject: targetDid,
                    createdAt: new Date().toISOString(),
                },
            }),
        },
        session
    );

    if (!res.ok) throw new Error('Failed to follow');
    const data = (await res.json()) as { uri: string };
    return data.uri;
}

export async function getMyAvatar(session: AtpSessionData): Promise<string | undefined> {
    const url = new URL('/xrpc/app.bsky.actor.getProfile', BSKY_PDS_HOST);
    url.searchParams.set('actor', session.did);

    const res = await authorizedFetch(url.toString(), { headers: { Accept: 'application/json' } }, session);
    if (!res.ok) return undefined;
    const data = await res.json();
    return data.avatar;
}



export async function toggleMuteActor(
  session: AtpSessionData,
  actorDid: string,
  isCurrentlyMuted: boolean
): Promise<boolean> {
  const endpoint = isCurrentlyMuted
    ? 'app.bsky.graph.unmuteActor'
    : 'app.bsky.graph.muteActor';

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/${endpoint}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actor: actorDid }),
    },
    session
  );

  if (!res.ok) {
    throw new Error(isCurrentlyMuted ? 'Failed to unmute account' : 'Failed to mute account');
  }
  return !isCurrentlyMuted;
}

export async function toggleBlockActor(
  session: AtpSessionData,
  subjectDid: string,
  existingBlockUri?: string
): Promise<string | undefined> {
  if (existingBlockUri) {
    const rkey = existingBlockUri.split('/').pop();
    const res = await authorizedFetch(
      `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.deleteRecord`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: session.did,
          collection: 'app.bsky.graph.block',
          rkey,
        }),
      },
      session
    );
    if (!res.ok) throw new Error('Failed to unblock account');
    return undefined;
  }

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.graph.block',
        record: {
          $type: 'app.bsky.graph.block',
          subject: subjectDid,
          createdAt: new Date().toISOString(),
        },
      }),
    },
    session
  );

  if (!res.ok) throw new Error('Failed to block account');
  const data = (await res.json()) as { uri: string };
  return data.uri;
}

export async function getMutedActors(session: AtpSessionData): Promise<ModeratedAccount[]> {
  const url = new URL('/xrpc/app.bsky.graph.getMutes', BSKY_PDS_HOST);
  url.searchParams.set('limit', '50');

  const res = await authorizedFetch(url.toString(), { headers: { Accept: 'application/json' } }, session);
  if (!res.ok) throw new Error('Failed to load muted accounts');

  const data = (await res.json()) as {
    mutes?: Array<{
      did: string;
      handle: string;
      displayName?: string;
      avatar?: string;
    }>;
  };

  return (data.mutes || []).map((actor) => ({
    did: actor.did,
    handle: actor.handle,
    displayName: actor.displayName,
    avatar: actor.avatar,
  }));
}

export async function getBlockedActors(session: AtpSessionData): Promise<ModeratedAccount[]> {
  const url = new URL('/xrpc/app.bsky.graph.getBlocks', BSKY_PDS_HOST);
  url.searchParams.set('limit', '50');

  const res = await authorizedFetch(url.toString(), { headers: { Accept: 'application/json' } }, session);
  if (!res.ok) throw new Error('Failed to load blocked accounts');

  const data = (await res.json()) as {
    blocks?: Array<{
      did: string;
      handle: string;
      displayName?: string;
      avatar?: string;
      viewer?: { blocking?: string };
    }>;
  };

  return (data.blocks || []).map((actor) => ({
    did: actor.did,
    handle: actor.handle,
    displayName: actor.displayName,
    avatar: actor.avatar,
    blockUri: actor.viewer?.blocking,
  }));
}

export async function exportAsBskyModList(
  session: AtpSessionData,
  listName: string,
  accounts: ModeratedAccount[]
): Promise<{ uri: string; webUrl: string }> {
  if (accounts.length === 0) throw new Error('No accounts to export');

  // 1. Create the app.bsky.graph.list record on the user's PDS
  const createListRes = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.graph.list',
        record: {
          $type: 'app.bsky.graph.list',
          purpose: 'app.bsky.graph.defs#modlist',
          name: listName.trim() || 'Dits Moderation List',
          description: 'Exported from Dits',
          createdAt: new Date().toISOString(),
        },
      }),
    },
    session
  );

  if (!createListRes.ok) throw new Error('Failed to create Bluesky moderation list');
  const createdList = (await createListRes.json()) as { uri: string };
  const rkey = createdList.uri.split('/').pop();

  // 2. Batch-add each account as an app.bsky.graph.listitem (chunks of 200 max per applyWrites)
  const writes = accounts.map((acc) => ({
    $type: 'com.atproto.repo.applyWrites#create',
    collection: 'app.bsky.graph.listitem',
    value: {
      $type: 'app.bsky.graph.listitem',
      subject: acc.did,
      list: createdList.uri,
      createdAt: new Date().toISOString(),
    },
  }));

  for (let i = 0; i < writes.length; i += 200) {
    const batchRes = await authorizedFetch(
      `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.applyWrites`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repo: session.did,
          writes: writes.slice(i, i + 200),
        }),
      },
      session
    );
    if (!batchRes.ok) throw new Error('Failed while adding accounts to moderation list');
  }

  return {
    uri: createdList.uri,
    webUrl: `https://bsky.app{session.handle}/lists/${rkey}`,
  };
}

export async function importBskyModList(
  session: AtpSessionData,
  listUrlOrUri: string,
  action: 'mute' | 'block'
): Promise<number> {
  let listUri = listUrlOrUri.trim();

  // Convert https://bsky.app{actor}/lists/{rkey} to at://{did}/app.bsky.graph.list/{rkey}
  const webMatch = listUri.match(/bsky\.app\/profile\/([^/]+)\/lists\/([^/?#]+)/i);
  if (webMatch) {
    const [, actor, rkey] = webMatch;
    const profileUrl = new URL('/xrpc/app.bsky.actor.getProfile', BSKY_PUBLIC_API);
    profileUrl.searchParams.set('actor', decodeURIComponent(actor));
    const profileRes = await fetch(profileUrl.toString());
    if (!profileRes.ok) throw new Error('Could not resolve list creator profile');
    const profileData = (await profileRes.json()) as { did: string };
    listUri = `at://${profileData.did}/app.bsky.graph.list/${rkey}`;
  }

  if (!listUri.startsWith('at://')) {
    throw new Error('Invalid Bluesky list URL or AT URI');
  }

  // Fetch up to 100 members from the Bluesky Moderation List
  const getListUrl = new URL('/xrpc/app.bsky.graph.getList', BSKY_PDS_HOST);
  getListUrl.searchParams.set('list', listUri);
  getListUrl.searchParams.set('limit', '100');

  const res = await authorizedFetch(getListUrl.toString(), { headers: { Accept: 'application/json' } }, session);
  if (!res.ok) throw new Error('Could not load Bluesky moderation list');

  const data = (await res.json()) as {
    items?: Array<{ subject?: { did: string } }>;
  };

  const dids = (data.items || [])
    .map((item) => item.subject?.did)
    .filter((did): did is string => Boolean(did && did !== session.did));

  for (const did of dids) {
    if (action === 'mute') {
      await toggleMuteActor(session, did, false);
    } else {
      await toggleBlockActor(session, did);
    }
  }

  return dids.length;
}
