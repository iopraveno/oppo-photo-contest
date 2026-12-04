import { NextResponse } from 'next/server';
import { requireSetkaniAdmin } from '@/lib/auth';
import { inviteEmail } from '@/lib/setkani-email';

export const dynamic = 'force-dynamic';

/** The invitation with the shared link and Brevo's unsubscribe tag, to paste into Brevo's custom-code editor. */
export async function GET() {
  await requireSetkaniAdmin();
  const { html } = inviteEmail('', { brevo: true });
  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pozvanka-brevo.html"',
      'Cache-Control': 'no-store',
    },
  });
}
