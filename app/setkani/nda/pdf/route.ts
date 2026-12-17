import type { NextRequest } from 'next/server';
import { findInviteByToken, SAMPLE_TOKEN } from '@/lib/setkani';
import { getNda } from '@/lib/nda/store';
import { ndaPdf } from '@/lib/nda/pdf';
import { ndaFileName, signedPdf } from '@/lib/nda/sign';

// The guest's own signed copy, by their personal link. The sample link gives an unsigned specimen.

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const pdfResponse = (pdf: Buffer, name: string) =>
  new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${ndaFileName(name)}"`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });

export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') || '';
  if (t === SAMPLE_TOKEN) {
    const pdf = await ndaPdf([{ id: SAMPLE_TOKEN, name: 'Jana Ukázková', birthDate: '', email: 'ukazka@example.com', place: '', signedAt: null, signature: null }]);
    return pdfResponse(pdf, 'ukazka');
  }
  const invite = await findInviteByToken(t);
  const nda = invite ? await getNda(invite.id) : null;
  if (!nda) return new Response('Dohoda nenalezena.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return pdfResponse(await signedPdf(nda), nda.name);
}
