import { DitsGifItem } from '@/lib/bsky/types';
import { NextRequest, NextResponse } from 'next/server';



export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  //const tenorKey = process.env.TENOR_API_KEY;
  const giphyKey = process.env.GIPHY_API_KEY;

//   // 1. Tenor v2 API (recommended — same provider Bluesky's official app uses)
//   if (tenorKey) {
//     const endpoint = q
//       ? `https://googleapis.com{encodeURIComponent(q)}&key=${tenorKey}&client_key=dits_bsky&limit=24&media_filter=gif,tinygif,jpg`
//       : `https://googleapis.com{tenorKey}&client_key=dits_bsky&limit=24&media_filter=gif,tinygif,jpg`;

//     const res = await fetch(endpoint);
//     if (!res.ok) return NextResponse.json({ results: [] }, { status: 502 });
//     const data = await res.json();

//     const results: DitsGifItem[] = (data.results || []).map((item: any) => {
//       const gif = item.media_formats?.gif;
//       const tiny = item.media_formats?.tinygif || gif;
//       const jpg = item.media_formats?.jpg || tiny;
//       return {
//         id: item.id,
//         title: item.content_description || item.title || 'GIF',
//         previewUrl: tiny?.url || '',
//         fullGifUrl: gif?.url || '',
//         thumbUrl: jpg?.url || '',
//         width: gif?.dims?.[0] || 320,
//         height: gif?.dims?.[1] || 240,
//       };
//     });

//     return NextResponse.json({ results });
//   }

  // 2. Giphy API fallback (if GIPHY_API_KEY is configured instead)
  if (giphyKey) {
    const endpoint = q
      ? `https://giphy.com{giphyKey}&q=${encodeURIComponent(q)}&limit=24&rating=pg-13`
      : `https://giphy.com{giphyKey}&limit=24&rating=pg-13`;

    const res = await fetch(endpoint);
    if (!res.ok) return NextResponse.json({ results: [] }, { status: 502 });
    const data = await res.json();

    const results: DitsGifItem[] = (data.data || []).map((item: any) => ({
      id: item.id,
      title: item.title || 'GIF',
      previewUrl: item.images?.fixed_width?.url || item.images?.original?.url || '',
      fullGifUrl: item.images?.original?.url || '',
      thumbUrl: item.images?.original_still?.url || '',
      width: Number(item.images?.original?.width) || 320,
      height: Number(item.images?.original?.height) || 240,
    }));

    return NextResponse.json({ results });
  }

  return NextResponse.json(
    { error: 'Missing TENOR_API_KEY or GIPHY_API_KEY in .env.local', results: [] },
    { status: 500 }
  );
}
