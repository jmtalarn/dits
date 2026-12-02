import { Agent, AppBskyFeedDefs, AppBskyRichtextFacet, AtpSessionData, RichText } from '@atproto/api';
import { authorizedFetch, BSKY_PDS_HOST, BSKY_PUBLIC_API } from './auth';
import { ComposerLinkPreview, DitsComment, DitsPost, DitsSlideItem, DitsExternalLink } from './types';

interface ThreadReplyNode {
  post?: AppBskyFeedDefs.PostView;
  replies?: ThreadReplyNode[];
}

function mapThreadReplies(nodes?: ThreadReplyNode[]): DitsComment[] {
  if (!nodes || nodes.length === 0) return [];

  const comments: DitsComment[] = [];

  for (const item of nodes) {
    const p = item.post;
    if (!p) continue;

    const record = p.record as { text?: string; facets?: AppBskyRichtextFacet.Main[] };
    comments.push({
      uri: p.uri,
      cid: p.cid,
      authorName: p.author.displayName || p.author.handle,
      authorHandle: p.author.handle,
      authorAvatar: p.author.avatar,
      text: record.text || '',
      facets: record.facets,
      indexedAt: p.indexedAt,
      likeCount: p.likeCount || 0,
      replies: mapThreadReplies(item.replies),
    });
  }

  return comments;
}

export async function getPostComments(postUri: string): Promise<DitsComment[]> {
  const url = new URL('/xrpc/app.bsky.feed.getPostThread', BSKY_PUBLIC_API);
  url.searchParams.set('uri', postUri);
  url.searchParams.set('depth', '6');
  url.searchParams.set('parentHeight', '0');

  const res = await authorizedFetch(url.toString(), { headers: { Accept: 'application/json' } }, null);
  if (!res.ok) return [];

  const data = await res.json();
  return mapThreadReplies(data.thread?.replies);
}

export async function postComment(
  session: AtpSessionData,
  rootPost: { uri: string; cid: string },
  text: string,
  parent?: { uri: string; cid: string } // <-- Optional parent comment
) {
  const rt = new RichText({ text: text.trim() });
  await rt.detectFacets(new Agent(BSKY_PUBLIC_API));

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.feed.post',
        record: {
          $type: 'app.bsky.feed.post',
          text: rt.text,
          facets: rt.facets,
          createdAt: new Date().toISOString(),
          reply: {
            root: { uri: rootPost.uri, cid: rootPost.cid },
            parent: parent ? { uri: parent.uri, cid: parent.cid } : { uri: rootPost.uri, cid: rootPost.cid },
          },
        },
      }),
    },
    session
  );

  if (!res.ok) throw new Error('Failed to post comment');
  const created = await res.json();
  return { ...created, facets: rt.facets };
}

export async function toggleReaction(
  session: AtpSessionData,
  collection: 'app.bsky.feed.like' | 'app.bsky.feed.repost',
  subject: { uri: string; cid: string },
  existingRecordUri?: string
): Promise<string | undefined> {
  if (existingRecordUri) {
    const rkey = existingRecordUri.split('/').pop();
    const res = await authorizedFetch(
      `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.deleteRecord`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repo: session.did, collection, rkey }),
      },
      session
    );
    if (!res.ok) throw new Error('Failed to remove reaction');
    return undefined;
  }

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: session.did,
        collection,
        record: {
          $type: collection,
          subject: { uri: subject.uri, cid: subject.cid },
          createdAt: new Date().toISOString(),
        },
      }),
    },
    session
  );

  if (!res.ok) throw new Error('Failed to add reaction');
  const data = (await res.json()) as { uri: string };
  return data.uri;
}

export async function createDitsPost(
  session: AtpSessionData,
  text: string,
  imageFiles: File[] = [],
  altTexts: string[] = [],
  externalLink?: ComposerLinkPreview | null,
  videoFile?: File | null,
  onVideoStatus?: (status: string) => void
): Promise<DitsPost> {

  const uploadedImages: { alt: string; image: unknown }[] = [];
  const localPreviews: { fullsize: string; alt: string }[] = [];

  for (const [index, file] of imageFiles.slice(0, 4).entries()) {
    const altText = (altTexts[index] || '').trim();
    const uploadRes = await authorizedFetch(
      `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.uploadBlob`,
      {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      },
      session
    );

    if (!uploadRes.ok) throw new Error(`Failed to upload image: ${file.name}`);
    const uploadData = await uploadRes.json();
    uploadedImages.push({ alt: altText, image: uploadData.blob });
    localPreviews.push({ fullsize: URL.createObjectURL(file), alt: altText });
  }


  const rt = new RichText({ text: text.trim() });
  await rt.detectFacets(new Agent(BSKY_PUBLIC_API));

  const record: Record<string, unknown> = {
    $type: 'app.bsky.feed.post',
    text: rt.text,
    facets: rt.facets,
    createdAt: new Date().toISOString(),
  };

   if (videoFile) {
    const videoBlob = await uploadBlueskyVideo(session, videoFile, onVideoStatus);
    record.embed = {
      $type: 'app.bsky.embed.video',
      video: videoBlob,
    };
  } else if (uploadedImages.length > 0) {
    record.embed = { $type: 'app.bsky.embed.images', images: uploadedImages };
  } else if (externalLink) {
    let thumbBlob: unknown = undefined;

    if (externalLink.thumb) {
      try {
        const imgRes = await fetch(externalLink.thumb);
        if (imgRes.ok) {
          const imgBlob = await imgRes.blob();
          if (imgBlob.size > 0 && imgBlob.size <= 950_000) {
            const uploadThumbRes = await authorizedFetch(
              `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.uploadBlob`,
              {
                method: 'POST',
                headers: { 'Content-Type': imgBlob.type || 'image/jpeg' },
                body: imgBlob,
              },
              session
            );
            if (uploadThumbRes.ok) {
              const uploadThumbData = await uploadThumbRes.json();
              thumbBlob = uploadThumbData.blob;
            }
          }
        }
      } catch {
        // Proceed without thumbnail if remote image blocks hotlinking/CORS
      }
    }
    record.embed = {
      $type: 'app.bsky.embed.external',
      external: {
        uri: externalLink.uri,
        title: externalLink.title || externalLink.uri,
        description: externalLink.description || '',
        ...(thumbBlob ? { thumb: thumbBlob } : {}),
      },
    };
  }

  const res = await authorizedFetch(
    `${BSKY_PDS_HOST}/xrpc/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record }),
    },
    session
  );

  if (!res.ok) throw new Error('Failed to publish post');
  const created = (await res.json()) as { uri: string; cid: string };
  const isGifExternal =
    uploadedImages.length === 0 &&
    Boolean(externalLink?.uri.split('?')[0].toLowerCase().endsWith('.gif'));

  const slides: DitsSlideItem[] =
    localPreviews.length > 0
      ? localPreviews.map((img) => ({ type: 'image', image: img }))
      : isGifExternal && externalLink
        ? [{ type: 'gif', gifUrl: externalLink.uri, image: externalLink.thumb ? { fullsize: externalLink.thumb, alt: externalLink.title } : undefined }]
        : [{ type: 'text', text: rt.text, facets: rt.facets }];

  let formattedExternalLink: DitsExternalLink | undefined = undefined;
  if (uploadedImages.length === 0 && externalLink && !isGifExternal) {
    let domain = '';
    try {
      domain = new URL(externalLink.uri).hostname.replace(/^www\./, '');
    } catch {
      domain = externalLink.uri;
    }
    formattedExternalLink = {
      uri: externalLink.uri,
      title: externalLink.title,
      description: externalLink.description,
      thumb: externalLink.thumb,
      domain,
    };
  }

  return {
    uri: created.uri,
    cid: created.cid,
    author: { did: session.did, handle: session.handle, displayName: session.handle },
    text: rt.text,
    facets: rt.facets,
    indexedAt: new Date().toISOString(),
    likeCount: 0,
    replyCount: 0,
    repostCount: 0,
    slides,
    ...(formattedExternalLink ? { externalLink: formattedExternalLink } : {}),
  };
}

async function uploadBlueskyVideo(
  session: AtpSessionData,
  videoFile: File,
  onStatusChange?: (status: string) => void
): Promise<unknown> {
  // 1. Request a short-lived service auth token for video.bsky.app
  const pdsHost = new URL(BSKY_PDS_HOST).hostname;
  const authUrl = new URL(`${BSKY_PDS_HOST}/xrpc/com.atproto.server.getServiceAuth`);
  authUrl.searchParams.set('aud', `did:web:${pdsHost}`);
  authUrl.searchParams.set('lxm', 'com.atproto.repo.uploadBlob');
  authUrl.searchParams.set('exp', String(Math.floor(Date.now() / 1000) + 60 * 30));

  const tokenRes = await authorizedFetch(authUrl.toString(), { method: 'GET' }, session);
  if (!tokenRes.ok) throw new Error('Failed to authorize video upload');
  const { token } = (await tokenRes.json()) as { token: string };

  // 2. Upload video bytes to Bluesky's video service
  onStatusChange?.('uploading');
  const uploadUrl = new URL('https://bsky.app');
  uploadUrl.searchParams.set('did', session.did);
  uploadUrl.searchParams.set('name', videoFile.name || 'video.mp4');

  const uploadRes = await fetch(uploadUrl.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': videoFile.type || 'video/mp4',
    },
    body: videoFile,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Video upload failed: ${errText || uploadRes.status}`);
  }

  let job = (await uploadRes.json()) as {
    jobId: string;
    state: string;
    blob?: unknown;
    error?: string;
  };

  // 3. Poll job status until transcoding finishes
  onStatusChange?.('processing');
  const statusUrl = new URL('https://bsky.app');
  statusUrl.searchParams.set('jobId', job.jobId);

  for (let attempt = 0; attempt < 40; attempt++) {
    if (job.state === 'JOB_STATE_COMPLETED' && job.blob) {
      return job.blob;
    }
    if (job.state === 'JOB_STATE_FAILED') {
      throw new Error(job.error || 'Video processing failed');
    }

    await new Promise((resolve) => setTimeout(resolve, 1500));
    const pollRes = await fetch(statusUrl.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (pollRes.ok) {
      const pollData = (await pollRes.json()) as { jobStatus: typeof job };
      job = pollData.jobStatus;
    }
  }

  throw new Error('Video processing timed out');
}



