import { NextRequest, NextResponse } from 'next/server';

function extractMetaTag(html: string, property: string): string | undefined {
  const regex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
    'i'
  );
  const match = html.match(regex);
  return match?.[1] || match?.[2];
}

function decodeHtmlEntities(str?: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url');
  if (!rawUrl) {
    return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: 'Invalid protocol' }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(parsedUrl.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DitsBot/1.0; +https://bsky.app)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to fetch target URL' }, { status: 502 });
    }

    const html = (await res.text()).slice(0, 150_000); // Read first 150KB for <head> tags
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);

    const title = decodeHtmlEntities(
      extractMetaTag(html, 'og:title') ||
        extractMetaTag(html, 'twitter:title') ||
        titleMatch?.[1] ||
        parsedUrl.hostname
    );

    const description = decodeHtmlEntities(
      extractMetaTag(html, 'og:description') ||
        extractMetaTag(html, 'twitter:description') ||
        extractMetaTag(html, 'description') ||
        ''
    );

    let image =
      extractMetaTag(html, 'og:image') ||
      extractMetaTag(html, 'twitter:image');

    if (image && !image.startsWith('http')) {
      try {
        image = new URL(image, parsedUrl.origin).toString();
      } catch {
        image = undefined;
      }
    }

    return NextResponse.json({
      uri: parsedUrl.toString(),
      title,
      description,
      thumb: image,
    });
  } catch {
    return NextResponse.json({ error: 'Preview fetch timed out or failed' }, { status: 500 });
  }
}
