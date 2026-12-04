'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETKANI } from '@/lib/config';
import {
  answersOpen, finalAnswer, findInviteByEmail, findInviteByToken, isEmail, listInvites, SAMPLE_TOKEN, SETKANI_PATH, TABLE, type Answer, type Invite,
} from '@/lib/setkani';
import { changeNotifyEmail, confirmEmail } from '@/lib/setkani-email';
import { sendMail } from '@/lib/mail';

type Stage = 'pozvanka' | 'pripominka';

const pageOf = (stage: Stage) => (stage === 'pozvanka' ? SETKANI_PATH : `${SETKANI_PATH}/pripominka`);

function back(stage: Stage, params: Record<string, string>): never {
  redirect(`${pageOf(stage)}?${new URLSearchParams(params).toString()}`);
}

function notifyList() {
  const raw = process.env.SETKANI_NOTIFY_EMAILS || process.env.PHOTOWALK_NOTIFY_EMAILS || '';
  return raw.split(/[\s,;]+/).map((e) => e.trim()).filter((e) => e.includes('@'));
}

async function answer(formData: FormData, stage: Stage) {
  const token = String(formData.get('t') || '');
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';

  // The sample from the admin's test e-mail shows the next state without saving anything.
  if (token === SAMPLE_TOKEN) back(stage, { t: token, ukazka: value });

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
    const res = await sendMail({ ...confirmEmail(invite.token), to: invite.email });
    if (!res.ok) console.error('setkani confirmation e-mail failed:', res.error);
  }

  // Only a change of mind is worth an e-mail to the team: someone who had said yes cancels, or the other way round.
  const to = notifyList();
  if (to.length && before && before !== value) {
    const coming = (await listInvites()).filter((i) => finalAnswer(i) === 'yes').length;
    await sendMail({ ...changeNotifyEmail(invite, value, stage, coming), to });
  }

  revalidatePath('/admin/setkani');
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
 * The form behind the shared link in the Brevo invitation (/setkani without a token): name, e-mail, yes or no.
 * Someone already on the list gets their answer updated; anyone else is added with source "odkaz", so the admin sees who came in that way.
 * Then the guest lands on their personal page, and a yes also gets a confirmation e-mail with that link.
 */
export async function answerOpen(formData: FormData) {
  const name = String(formData.get('name') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const email = String(formData.get('email') || '').trim().toLowerCase().slice(0, 200);
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';
  const v = value === 'no' ? 'ne' : 'ano';

  // Honeypot filled in: a bot. Show the form again and save nothing.
  if (String(formData.get('website') || '')) redirect(`${SETKANI_PATH}?v=${v}`);
  if (!answersOpen()) redirect(SETKANI_PATH);
  if (!name || !isEmail(email)) {
    redirect(`${SETKANI_PATH}?${new URLSearchParams({ v, chyba: 'udaje', jmeno: name, email }).toString()}`);
  }

  const supabase = createAdminClient();
  const now = new Date().toISOString();
  const existing = await findInviteByEmail(email);
  const before = existing ? finalAnswer(existing) : null;
  let saved: Invite | null = null;

  if (existing) {
    const patch = {
      rsvp: value,
      rsvp_at: now,
      ...(existing.name ? {} : { name }),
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
  if (!saved) redirect(`${SETKANI_PATH}?${new URLSearchParams({ v, chyba: 'ulozeni', jmeno: name, email }).toString()}`);

  // A yes gets the details and the personal link by e-mail (only once, not again for the same answer).
  if (value === 'yes' && before !== 'yes') {
    const res = await sendMail({ ...confirmEmail(saved.token), to: saved.email });
    if (!res.ok) console.error('setkani confirmation e-mail failed:', res.error);
  }

  // The team hears about every new answer from the shared link and every change of mind.
  const to = notifyList();
  if (to.length && before !== value) {
    const coming = (await listInvites()).filter((i) => finalAnswer(i) === 'yes').length;
    await sendMail({ ...changeNotifyEmail(saved, value, 'odkaz', coming, before === null), to });
  }

  revalidatePath('/admin/setkani');
  redirect(`${SETKANI_PATH}?t=${saved.token}`);
}
