'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETKANI } from '@/lib/config';
import {
  answersOpen, emailFromLink, finalAnswer, findInviteByEmail, findInviteByToken, isEmail, listInvites, SAMPLE_TOKEN, SETKANI_PATH, TABLE, type Answer, type Invite,
} from '@/lib/setkani';
import { changeNotifyEmail, confirmEmail } from '@/lib/setkani-email';
import { sendMail } from '@/lib/mail';
import { hasSignedNda, ndaReady } from '@/lib/nda/store';

type Stage = 'pozvanka' | 'pripominka';

const pageOf = (stage: Stage) => (stage === 'pozvanka' ? SETKANI_PATH : `${SETKANI_PATH}/pripominka`);

function back(stage: Stage, params: Record<string, string>): never {
  redirect(`${pageOf(stage)}?${new URLSearchParams(params).toString()}`);
}

/** After a yes the guest goes straight on to sign the non-disclosure agreement, unless they already have. */
async function needsNda(inviteId: string) {
  return (await ndaReady()) && !(await hasSignedNda(inviteId));
}

function notifyList() {
  const raw = process.env.SETKANI_NOTIFY_EMAILS || process.env.PHOTOWALK_NOTIFY_EMAILS || '';
  return raw.split(/[\s,;]+/).map((e) => e.trim()).filter((e) => e.includes('@'));
}

async function answer(formData: FormData, stage: Stage) {
  const token = String(formData.get('t') || '');
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';

  // The sample from the admin's test e-mail shows the next state without saving anything.
  if (token === SAMPLE_TOKEN) {
    if (value === 'yes') redirect(`${SETKANI_PATH}/nda?t=${SAMPLE_TOKEN}`);
    back(stage, { t: token, ukazka: value });
  }

  const invite = await findInviteByToken(token);
  if (!invite || !answersOpen()) back(stage, { t: token });

  const before = finalAnswer(invite);
  const now = new Date().toISOString();
  const patch = stage === 'pozvanka' ? { rsvp: value, rsvp_at: now } : { reconfirm: value, reconfirm_at: now };
  const { error } = await createAdminClient().from(TABLE).update(patch).eq('id', invite.id);
  if (error) {
    console.error('setkani answer failed:', error.message);
    back(stage, { t: token, chyba: 'ulozeni' });
  }

  // Guests from the shared Brevo link have no e-mail with their personal link yet: send it when they switch to yes here.
  if (stage === 'pozvanka' && invite.source === 'odkaz' && value === 'yes' && before !== 'yes') {
    const res = await sendMail({ ...confirmEmail(invite.token, { nda: await needsNda(invite.id) }), to: invite.email });
    if (!res.ok) console.error('setkani confirmation e-mail failed:', res.error);
  }

  // Only a change of mind is worth an e-mail to the team: someone who had said yes cancels, or the other way round.
  const to = notifyList();
  if (to.length && before && before !== value) {
    const coming = (await listInvites()).filter((i) => finalAnswer(i) === 'yes').length;
    await sendMail({ ...changeNotifyEmail(invite, value, stage, coming), to });
  }

  revalidatePath('/admin/setkani');
  if (value === 'yes' && (await needsNda(invite.id))) redirect(`${SETKANI_PATH}/nda?t=${invite.token}`);
  back(stage, { t: token });
}

/** "Ano, přijdu" / "Nemůžu" on /setkani (link from the invitation). */
export async function answerInvite(formData: FormData) {
  await answer(formData, 'pozvanka');
}

/** "Ano, přijdu" / "Nakonec nemůžu" on /setkani/pripominka (link from the reminder). */
export async function answerReminder(formData: FormData) {
  await answer(formData, 'pripominka');
}

/**
 * Saves an answer that came without a personal token: from the Brevo link carrying the contact's e-mail, or from the fallback form.
 * Someone already on the list gets their answer updated; anyone else is added with source "odkaz", so the admin sees who came in that way.
 * Then the guest lands on their personal page; a yes also gets a confirmation e-mail with that link.
 */
async function saveOpenAnswer(name: string, email: string, value: Answer, retry: string): Promise<never> {
  const supabase = createAdminClient();
  const now = new Date().toISOString();
  const existing = await findInviteByEmail(email);
  const before = existing ? finalAnswer(existing) : null;
  let saved: Invite | null = null;

  if (existing) {
    const patch = {
      rsvp: value,
      rsvp_at: now,
      ...(existing.name || !name ? {} : { name }),
      // They got the invitation through Brevo, so the admin should not offer to send it again.
      ...(existing.invite_sent_at ? {} : { invite_sent_at: now }),
    };
    const { data, error } = await supabase.from(TABLE).update(patch).eq('id', existing.id).select('*').single();
    if (error) console.error('setkani open answer (update) failed:', error.message);
    saved = (data as Invite) ?? null;
  } else {
    const { data, error } = await supabase
      .from(TABLE)
      .insert({ event: SETKANI.slug, name, email, source: 'odkaz', invite_sent_at: now, rsvp: value, rsvp_at: now })
      .select('*')
      .single();
    if (error) console.error('setkani open answer (insert) failed:', error.message);
    saved = (data as Invite) ?? null;
  }
  if (!saved) redirect(`${SETKANI_PATH}?${retry}&chyba=ulozeni`);

  // A yes gets the details and the personal link by e-mail (only once, not again for the same answer).
  if (value === 'yes' && before !== 'yes') {
    const res = await sendMail({ ...confirmEmail(saved.token, { nda: await needsNda(saved.id) }), to: saved.email });
    if (!res.ok) console.error('setkani confirmation e-mail failed:', res.error);
  }

  // The team hears about every new answer that came this way and every change of mind.
  const to = notifyList();
  if (to.length && before !== value) {
    const coming = (await listInvites()).filter((i) => finalAnswer(i) === 'yes').length;
    await sendMail({ ...changeNotifyEmail(saved, value, 'odkaz', coming, before === null), to });
  }

  revalidatePath('/admin/setkani');
  if (value === 'yes' && (await needsNda(saved.id))) redirect(`${SETKANI_PATH}/nda?t=${saved.token}`);
  redirect(`${SETKANI_PATH}?t=${saved.token}`);
}

/** One tap on /setkani?e={{ contact.EMAIL }} (the link in the Brevo invitation): nothing to fill in. */
export async function answerByEmail(formData: FormData) {
  const email = emailFromLink(String(formData.get('e') || '')).slice(0, 200);
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';
  const v = value === 'no' ? 'ne' : 'ano';
  if (!answersOpen()) redirect(SETKANI_PATH);
  // Without a usable e-mail, fall back to the form.
  if (!isEmail(email)) redirect(`${SETKANI_PATH}?v=${v}`);
  await saveOpenAnswer('', email, value, new URLSearchParams({ e: email, v }).toString());
}

/** The fallback form on /setkani with nothing in the link (a forwarded or trimmed link): name, e-mail, yes or no. */
export async function answerOpen(formData: FormData) {
  const name = String(formData.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const email = String(formData.get('email') || '').trim().toLowerCase().slice(0, 200);
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';
  const v = value === 'no' ? 'ne' : 'ano';

  // Honeypot filled in: a bot. Show the form again and save nothing.
  if (String(formData.get('website') || '')) redirect(`${SETKANI_PATH}?v=${v}`);
  if (!answersOpen()) redirect(SETKANI_PATH);
  const retry = new URLSearchParams({ v, jmeno: name, email }).toString();
  if (!name || !isEmail(email)) redirect(`${SETKANI_PATH}?${retry}&chyba=udaje`);
  await saveOpenAnswer(name, email, value, retry);
}
