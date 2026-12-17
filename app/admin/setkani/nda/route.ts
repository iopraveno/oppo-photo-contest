import type { NextRequest } from 'next/server';
import { requireSetkaniAdmin } from '@/lib/auth';
import { finalAnswer, listInvites } from '@/lib/setkani';
import { getNda, listNdas } from '@/lib/nda/store';
import { ndaPdf, type NdaPdfInput } from '@/lib/nda/pdf';
import { ndaFileName, pdfInput, signedPdf } from '@/lib/nda/sign';

// Agreements for the admin:
//   ?id=<guest>   the signed copy (or that guest's copy to sign by hand, if not signed yet)
//   ?tisk=1       one file with every guest who is coming and has not signed, to print for the door
//   ?podepsane=1  one file with the signed copies of every guest who is coming
//   ?prazdna=1    a blank copy without a name

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const unsigned = (id: string, name: string, email: string): NdaPdfInput => ({ id, name, birthDate: '', email, place: '', signedAt: null, signature: null });

function pdfResponse(pdf: Buffer, filename: string) {
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function GET(request: NextRequest) {
  await requireSetkaniAdmin();
  const q = request.nextUrl.searchParams;

  if (q.get('prazdna')) {
    return pdfResponse(await ndaPdf([unsigned('prazdna', ' ', ' ')]), 'NDA-OPPO-prazdna.pdf');
  }

  const invites = await listInvites();

  if (q.get('tisk')) {
    const ndas = await listNdas();
    const toPrint = invites.filter((i) => finalAnswer(i) === 'yes' && !ndas.has(i.id));
    if (!toPrint.length) return new Response('Všichni, kdo přijdou, už dohodu podepsali.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const pdf = await ndaPdf(toPrint.map((i) => unsigned(i.id, i.name || ' ', i.email)));
    return pdfResponse(pdf, 'NDA-OPPO-k-podpisu.pdf');
  }

  if (q.get('podepsane')) {
    const ndas = await listNdas();
    const signed = invites.filter((i) => finalAnswer(i) === 'yes' && ndas.has(i.id));
    if (!signed.length) return new Response('Zatím nikdo z těch, kdo přijdou, dohodu nepodepsal.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const records = (await Promise.all(signed.map((i) => getNda(i.id)))).filter((r) => r !== null);
    records.sort((a, b) => a.name.localeCompare(b.name, 'cs'));
    return pdfResponse(await ndaPdf(records.map(pdfInput)), 'NDA-OPPO-podepsane.pdf');
  }

  const id = q.get('id') || '';
  const invite = invites.find((i) => i.id === id);
  if (!invite) return new Response('Host nenalezen.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const nda = await getNda(invite.id);
  if (nda) return pdfResponse(await signedPdf(nda), ndaFileName(nda.name));
  return pdfResponse(await ndaPdf([unsigned(invite.id, invite.name || ' ', invite.email)]), ndaFileName(invite.name || invite.email));
}
