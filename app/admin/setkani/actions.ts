'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSetkaniAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { SETKANI } from '@/lib/config';
import {
  finalAnswer,
  listInvites,
  parseGuestList,
  photowalkGuests,
  SAMPLE_TOKEN,
  setkaniReady,
  surveyGuests,
  TABLE,
  type Answer,
  type Invite,
  type InviteSource,
} from '@/lib/setkani';
import { inviteEmail, reminderEmail } from '@/lib/setkani-email';
import { sendMail } from '@/lib/mail';

const PATH = '/admin/setkani';

function back(params: Record<string, string>): never {
  redirect(`${PATH}?${new URLSearchParams(params).toString()}`);
}

async function ensureReady() {
  if (!(await setkaniReady())) back({ err: 'Nejdřív je potřeba v Supabase spustit supabase/setkani.sql (kód je níž na stránce).' });
}

const people = (n: number) => (n === 1 ? '1 hostovi' : `${n} hostům`);
const guests = (n: number) => (n === 1 ? '1 host' : n >= 2 && n <= 4 ? `${n} hosté` : `${n} hostů`);

// ---- Guest list -------------------------------------------------------------

async function addMany(list: { name: string; email: string }[], source: InviteSource) {
  if (list.length === 0) return { added: 0, existing: 0 };
  const supabase = createAdminClient();
  const existing = new Set((await listInvites()).map((i) => i.email));
  const fresh = list.filter((g) => !existing.has(g.email));
  if (fresh.length) {
    const { error } = await supabase
      .from(TABLE)
      .upsert(
        fresh.map((g) => ({ event: SETKANI.slug, name: g.name, email: g.email, source })),
        { onConflict: 'event,email', ignoreDuplicates: true },
      );
    if (error) back({ err: `Uložení se nepovedlo: ${error.message}` });
  }
  return { added: fresh.length, existing: list.length - fresh.length };
}

export async function addGuests(formData: FormData) {
  await requireSetkaniAdmin();
  await ensureReady();
  const { guests: list, skipped } = parseGuestList(String(formData.get('list') || ''));
  if (list.length === 0) back({ err: 'V seznamu jsem nenašel žádný e-mail. Každého hosta dej na samostatný řádek.' });
  const { added, existing } = await addMany(list, 'rucne');
  revalidatePath(PATH);
  const parts = [`Přidáno: ${guests(added)}.`];
  if (existing) parts.push(`${existing} už v seznamu byl(o), přeskočeno.`);
  if (skipped.length) parts.push(`Bez e-mailu, přeskočeno: ${skipped.join(' | ')}`);
  back({ ok: parts.join(' ') });
}

export async function importGuests(formData: FormData) {
  await requireSetkaniAdmin();
  await ensureReady();
  const from = formData.get('from') === 'dotaznik' ? 'dotaznik' : 'photowalk';
  const list = from === 'dotaznik' ? await surveyGuests() : await photowalkGuests();
  if (list.length === 0) {
    back({ err: from === 'dotaznik' ? 'V dotaznících není nikdo, kdo by chtěl na setkání a nechal e-mail se souhlasem.' : 'Na photo walku nikdo neměl potvrzené místo.' });
  }
  const { added, existing } = await addMany(list, from);
  revalidatePath(PATH);
  back({ ok: `${from === 'dotaznik' ? 'Z dotazníků' : 'Z photo walku'}: přidáno ${guests(added)}${existing ? `, ${existing} už v seznamu byl(o)` : ''}.` });
}

export async function deleteInvite(formData: FormData) {
  await requireSetkaniAdmin();
  const id = String(formData.get('id') || '');
  if (formData.get('confirm') !== 'ano') back({ err: 'Pro smazání napiš do políčka „ano“.' });
  const invite = (await listInvites()).find((i) => i.id === id);
  if (!invite) back({ err: 'Host nenalezen.' });
  await createAdminClient().from(TABLE).delete().eq('id', invite.id);
  revalidatePath(PATH);
  back({ ok: `${invite.name || invite.email} je ze seznamu pryč.` });
}

/** When someone answers by phone or in person. Counts as their latest answer. */
export async function markAnswer(formData: FormData) {
  await requireSetkaniAdmin();
  const id = String(formData.get('id') || '');
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';
  const invite = (await listInvites()).find((i) => i.id === id);
  if (!invite) back({ err: 'Host nenalezen.' });
  const now = new Date().toISOString();
  // A guest who already confirmed the reminder gets the manual answer there too, so the latest answer is clear.
  const patch = invite.reconfirm ? { rsvp: value, rsvp_at: now, reconfirm: value, reconfirm_at: now } : { rsvp: value, rsvp_at: now };
  await createAdminClient().from(TABLE).update(patch).eq('id', invite.id);
  revalidatePath(PATH);
  back({ ok: `${invite.name || invite.email}: ${value === 'yes' ? 'přijde' : 'nepřijde'}.` });
}

// ---- Invitation -------------------------------------------------------------

async function sendInviteTo(i: Invite) {
  const res = await sendMail({ ...inviteEmail(i.token), to: i.email });
  if (res.ok) await createAdminClient().from(TABLE).update({ invite_sent_at: new Date().toISOString() }).eq('id', i.id);
  return res;
}

/** mode "nove": guests who have not had the invitation yet. "znovu": invited but no answer. */
export async function sendInvites(formData: FormData) {
  await requireSetkaniAdmin();
  await ensureReady();
  const again = formData.get('mode') === 'znovu';
  const targets = (await listInvites()).filter((i) => (again ? i.invite_sent_at && !finalAnswer(i) : !i.invite_sent_at));
  if (targets.length === 0) back({ err: again ? 'Všichni pozvaní už odpověděli.' : 'Všichni hosté už pozvánku dostali.' });

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendInviteTo(i);
    if (res.ok) sent += 1;
    else failed.push(`${i.email} (${res.error})`);
  }
  revalidatePath(PATH);
  if (failed.length) back({ err: `Pozvánka odešla ${people(sent)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.` });
  back({ ok: `Pozvánka odešla ${people(sent)}. Odpovědi uvidíš tady v tabulce.` });
}

export async function sendInvite(formData: FormData) {
  await requireSetkaniAdmin();
  const invite = (await listInvites()).find((i) => i.id === String(formData.get('id') || ''));
  if (!invite) back({ err: 'Host nenalezen.' });
  const res = await sendInviteTo(invite);
  revalidatePath(PATH);
  if (!res.ok) back({ err: `Pozvánku se nepodařilo odeslat: ${res.error}` });
  back({ ok: `Pozvánka odešla na ${invite.email}. Odpověď serveru: ${res.response}` });
}

export async function sendInviteTest() {
  const user = await requireSetkaniAdmin();
  const mail = inviteEmail(SAMPLE_TOKEN);
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `Testovací pozvánku se nepodařilo odeslat: ${res.error}` });
  back({ ok: `Ukázka pozvánky odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží. Kdyby nedorazila, mrkni do spamu.` });
}

// ---- Reminder ---------------------------------------------------------------

async function sendReminderTo(i: Invite) {
  const res = await sendMail({ ...reminderEmail(i.token), to: i.email });
  if (res.ok) await createAdminClient().from(TABLE).update({ reminder_sent_at: new Date().toISOString() }).eq('id', i.id);
  return res;
}

/** mode "nove": said yes and have not had the reminder. "znovu": said yes and did not confirm the reminder yet. */
export async function sendReminders(formData: FormData) {
  await requireSetkaniAdmin();
  await ensureReady();
  const again = formData.get('mode') === 'znovu';
  const targets = (await listInvites()).filter(
    (i) => finalAnswer(i) === 'yes' && !i.reconfirm && (again ? Boolean(i.reminder_sent_at) : !i.reminder_sent_at),
  );
  if (targets.length === 0) {
    back({ err: again ? 'Všichni, kdo připomínku dostali, už znovu odpověděli.' : 'Všichni, kdo přijdou, už připomínku dostali.' });
  }

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendReminderTo(i);
    if (res.ok) sent += 1;
    else failed.push(`${i.email} (${res.error})`);
  }
  revalidatePath(PATH);
  if (failed.length) back({ err: `Připomínka odešla ${people(sent)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.` });
  back({ ok: `Připomínka odešla ${people(sent)}.` });
}

export async function sendReminder(formData: FormData) {
  await requireSetkaniAdmin();
  const invite = (await listInvites()).find((i) => i.id === String(formData.get('id') || ''));
  if (!invite || finalAnswer(invite) !== 'yes') back({ err: 'Připomínka jde poslat jen těm, kdo řekli, že přijdou.' });
  const res = await sendReminderTo(invite);
  revalidatePath(PATH);
  if (!res.ok) back({ err: `Připomínku se nepodařilo odeslat: ${res.error}` });
  back({ ok: `Připomínka odešla na ${invite.email}.` });
}

export async function sendReminderTest() {
  const user = await requireSetkaniAdmin();
  const mail = reminderEmail(SAMPLE_TOKEN);
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `Testovací připomínku se nepodařilo odeslat: ${res.error}` });
  back({ ok: `Ukázka připomínky odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží.` });
}
