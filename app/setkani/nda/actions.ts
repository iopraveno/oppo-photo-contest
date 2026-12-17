'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { finalAnswer, findInviteByToken, listInvites, SAMPLE_TOKEN, SETKANI_PATH, TABLE } from '@/lib/setkani';
import { ndaSignedEmail, ndaTeamEmail } from '@/lib/setkani-email';
import { sendMail } from '@/lib/mail';
import { NDA, parseBirthDate } from '@/lib/nda/text';
import { getNda, hasSignedNda, listNdas, NDA_TABLE, type NdaRecord } from '@/lib/nda/store';
import { isSignaturePng, ndaFileName, ndaHash, signedPdf } from '@/lib/nda/sign';

const PAGE = `${SETKANI_PATH}/nda`;

function notifyList() {
  const raw = process.env.SETKANI_NOTIFY_EMAILS || process.env.PHOTOWALK_NOTIFY_EMAILS || '';
  return raw.split(/[\s,;]+/).map((e) => e.trim()).filter((e) => e.includes('@'));
}

const clean = (v: FormDataEntryValue | null, max: number) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** "Podepsat dohodu" on /setkani/nda: saves the signature, then sends the signed PDF to the guest and the team. */
export async function signNda(formData: FormData) {
  const token = String(formData.get('t') || '');
  const name = clean(formData.get('name'), 120);
  const place = clean(formData.get('place'), 80);
  const birthRaw = clean(formData.get('birth'), 20);
  const birthDate = parseBirthDate(birthRaw);
  const signature = String(formData.get('signature') || '');
  const agreed = formData.get('agree') === 'on';

  if (token === SAMPLE_TOKEN) redirect(`${PAGE}?t=${SAMPLE_TOKEN}&ukazka=podepsano`);

  const invite = await findInviteByToken(token);
  if (!invite) redirect(`${PAGE}?t=${encodeURIComponent(token)}`);
  if (finalAnswer(invite) !== 'yes') redirect(`${SETKANI_PATH}?t=${invite.token}`);
  if (await hasSignedNda(invite.id)) redirect(`${PAGE}?t=${invite.token}`);

  const retry = (chyba: string) => redirect(`${PAGE}?${new URLSearchParams({ t: invite.token, chyba, jmeno: name, misto: place, narozeni: birthRaw }).toString()}`);
  if (name.length < 3 || !place || !agreed) retry('udaje');
  if (!birthDate) return retry('narozeni');
  if (!isSignaturePng(signature)) retry('podpis');

  const h = await headers();
  const signedAt = new Date().toISOString();
  const record: NdaRecord = {
    invite_id: invite.id,
    name,
    birth_date: birthDate,
    email: invite.email,
    place,
    signature,
    signed_at: signedAt,
    ip: (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || null,
    user_agent: (h.get('user-agent') || '').slice(0, 400) || null,
    doc_version: NDA.version,
    doc_hash: ndaHash({ name, birthDate, email: invite.email, place, signedAt, signature }),
  };

  const supabase = createAdminClient();
  const { error } = await supabase.from(NDA_TABLE).insert(record);
  if (error) {
    // A double click lands here once the first one has saved: nothing lost.
    if (await hasSignedNda(invite.id)) redirect(`${PAGE}?t=${invite.token}`);
    console.error('setkani NDA save failed:', error.message);
    retry('ulozeni');
  }
  if (!invite.name) await supabase.from(TABLE).update({ name }).eq('id', invite.id);

  // The signed copy for the guest and the team. If e-mail fails, the PDF is still on the page and in the admin.
  try {
    const saved = (await getNda(invite.id)) ?? record;
    const pdf = await signedPdf(saved);
    const attachment = { filename: ndaFileName(name), content: pdf, contentType: 'application/pdf' };
    const res = await sendMail({ ...ndaSignedEmail(invite.token), to: invite.email, attachments: [attachment] });
    if (!res.ok) console.error('setkani NDA e-mail to guest failed:', res.error);
    const to = notifyList();
    if (to.length) {
      const [invites, ndas] = await Promise.all([listInvites(), listNdas()]);
      const coming = invites.filter((i) => finalAnswer(i) === 'yes');
      const signed = coming.filter((i) => ndas.has(i.id)).length;
      await sendMail({ ...ndaTeamEmail({ name, email: invite.email }, signed, coming.length), to, attachments: [attachment] });
    }
  } catch (e) {
    console.error('setkani NDA PDF or e-mail failed:', e);
  }

  revalidatePath('/admin/setkani');
  redirect(`${PAGE}?t=${invite.token}`);
}
