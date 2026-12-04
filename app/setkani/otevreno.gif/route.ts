import type { NextRequest } from 'next/server';
import { markSeen, SAMPLE_TOKEN } from '@/lib/setkani';

// Tracking image in the invitation and the reminder: a transparent 1×1 GIF that notes the first open.
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') || '';
  const kind = request.nextUrl.searchParams.get('k');
  if (t !== SAMPLE_TOKEN) await markSeen(t, kind === 'pripominka' ? 'reminder_opened_at' : 'invite_opened_at');
  return new Response(new Uint8Array(GIF), {
    headers: {
      'Content-Type': 'image/gif',
      'Content-Length': String(GIF.length),
      'Cache-Control': 'no-store, no-cache, must-revalidate, private, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
