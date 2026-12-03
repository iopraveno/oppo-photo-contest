'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { answersOpen, finalAnswer, findInviteByToken, listInvites, SAMPLE_TOKEN, SETKANI_PATH, TABLE, type Answer } from '@/lib/setkani';
import { changeNotifyEmail } from '@/lib/setkani-email';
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
