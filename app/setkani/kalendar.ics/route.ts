import { buildIcs } from '@/lib/setkani';

export function GET() {
  return new Response(buildIcs(), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="oppo-ukazka-novinek.ics"',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
