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

const text = (body: string, status: number) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export async function GET(request: NextRequest) {
  const t = request.nextUrl.searchParams.get('t') || '';
  try {
    if (t === SAMPLE_TOKEN) {
      const pdf = await ndaPdf([{ id: SAMPLE_TOKEN, name: 'Jana Ukázková', birthDate: '', email: 'ukazka@example.com', place: '', signedAt: null, signature: null }]);
      return pdfResponse(pdf, 'ukazka');
    }
    const invite = await findInviteByToken(t);
    const nda = invite ? await getNda(invite.id) : null;
    if (!nda) return text('Dohoda nenalezena.', 404);
    return pdfResponse(await signedPdf(nda), nda.name);
  } catch (err) {
    console.error('NDA PDF failed', err);
    return text('PDF se teď nepodařilo připravit. Podepsaná dohoda je uložená, zkuste to prosím za chvíli znovu.', 500);
  }
}
