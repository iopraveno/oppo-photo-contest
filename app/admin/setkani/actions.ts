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
  thanksReady,
  type Answer,
  type Invite,
  type InviteSource,
} from '@/lib/setkani';
import { inviteEmail, ndaRequestEmail, reminderEmail, thanksEmail } from '@/lib/setkani-email';
import { listNdas, ndaReady } from '@/lib/nda/store';
import { sendMail } from '@/lib/mail';
import { adminLang } from '@/lib/admin-lang-server';
import { confirmsDelete, type T } from '@/lib/admin-lang';

const PATH = '/admin/setkani';

function back(params: Record<string, string>): never {
  redirect(`${PATH}?${new URLSearchParams({ ...params, n: Date.now().toString(36) }).toString()}`);
}

async function ensureReady(t: T) {
  if (!(await setkaniReady())) {
    back({ err: t('Nejdřív je potřeba v Supabase spustit supabase/setkani.sql (kód je níž na stránce).', 'First run supabase/setkani.sql in Supabase (the code is further down the page).') });
  }
}

const people = (n: number, t: T) => t(n === 1 ? '1 hostovi' : `${n} hostům`, n === 1 ? '1 guest' : `${n} guests`);
const guests = (n: number, t: T) => t(n === 1 ? '1 host' : n >= 2 && n <= 4 ? `${n} hosté` : `${n} hostů`, n === 1 ? '1 guest' : `${n} guests`);

// ---- Guest list -------------------------------------------------------------

async function addMany(list: { name: string; email: string }[], source: InviteSource, t: T) {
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
    if (error) back({ err: `${t('Uložení se nepovedlo', 'Saving failed')}: ${error.message}` });
  }
  return { added: fresh.length, existing: list.length - fresh.length };
}

export async function addGuests(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureReady(t);
  const { guests: list, skipped } = parseGuestList(String(formData.get('list') || ''));
  if (list.length === 0) back({ err: t('V seznamu jsem nenašel žádný e-mail. Každého hosta dej na samostatný řádek.', 'No e-mail found in the list. Put each guest on its own line.') });
  const { added, existing } = await addMany(list, 'rucne', t);
  revalidatePath(PATH);
  const parts = [t(`Přidáno: ${guests(added, t)}.`, `Added: ${guests(added, t)}.`)];
  if (existing) parts.push(t(`${existing} už v seznamu byl(o), přeskočeno.`, `${existing} already on the list, skipped.`));
  if (skipped.length) parts.push(`${t('Bez e-mailu, přeskočeno', 'No e-mail, skipped')}: ${skipped.join(' | ')}`);
  back({ ok: parts.join(' ') });
}

export async function importGuests(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureReady(t);
  const from = formData.get('from') === 'dotaznik' ? 'dotaznik' : 'photowalk';
  const list = from === 'dotaznik' ? await surveyGuests() : await photowalkGuests();
  if (list.length === 0) {
    back({
      err:
        from === 'dotaznik'
          ? t('V dotaznících není nikdo, kdo by chtěl na setkání a nechal e-mail se souhlasem.', 'Nobody in the surveys wants to meet and left an e-mail with consent.')
          : t('Na photo walku nikdo neměl potvrzené místo.', 'Nobody had a confirmed place on the photo walk.'),
    });
  }
  const { added, existing } = await addMany(list, from, t);
  revalidatePath(PATH);
  const where = from === 'dotaznik' ? t('Z dotazníků', 'From the surveys') : t('Z photo walku', 'From the photo walk');
  back({
    ok: t(
      `${where}: přidáno ${guests(added, t)}${existing ? `, ${existing} už v seznamu byl(o)` : ''}.`,
      `${where}: added ${guests(added, t)}${existing ? `, ${existing} already on the list` : ''}.`,
    ),
  });
}

export async function deleteInvite(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  const id = String(formData.get('id') || '');
  if (!confirmsDelete(formData.get('confirm'))) back({ err: t('Pro smazání napiš do políčka „ano“.', 'To delete, type "yes" into the box.') });
  const invite = (await listInvites()).find((i) => i.id === id);
  if (!invite) back({ err: t('Host nenalezen.', 'Guest not found.') });
  await createAdminClient().from(TABLE).delete().eq('id', invite.id);
  revalidatePath(PATH);
  back({ ok: t(`${invite.name || invite.email} je ze seznamu pryč.`, `${invite.name || invite.email} is off the list.`) });
}

/** When someone answers by phone or in person. Counts as their latest answer. */
export async function markAnswer(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  const id = String(formData.get('id') || '');
  const value: Answer = formData.get('answer') === 'no' ? 'no' : 'yes';
  const invite = (await listInvites()).find((i) => i.id === id);
  if (!invite) back({ err: t('Host nenalezen.', 'Guest not found.') });
  const now = new Date().toISOString();
  // A guest who already confirmed the reminder gets the manual answer there too, so the latest answer is clear.
  const patch = invite.reconfirm ? { rsvp: value, rsvp_at: now, reconfirm: value, reconfirm_at: now } : { rsvp: value, rsvp_at: now };
  await createAdminClient().from(TABLE).update(patch).eq('id', invite.id);
  revalidatePath(PATH);
  back({ ok: `${invite.name || invite.email}: ${value === 'yes' ? t('přijde', 'coming') : t('nepřijde', 'not coming')}.` });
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
  const { t } = await adminLang();
  await ensureReady(t);
  const again = formData.get('mode') === 'znovu';
  const targets = (await listInvites()).filter((i) => (again ? i.invite_sent_at && !finalAnswer(i) : !i.invite_sent_at));
  if (targets.length === 0) {
    back({ err: again ? t('Všichni pozvaní už odpověděli.', 'Everyone invited has already answered.') : t('Všichni hosté už pozvánku dostali.', 'Every guest has already had the invitation.') });
  }

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendInviteTo(i);
    if (res.ok) sent += 1;
    else failed.push(`${i.email} (${res.error})`);
  }
  revalidatePath(PATH);
  if (failed.length) {
    back({
      err: t(
        `Pozvánka odešla ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.`,
        `Invitation sent to ${people(sent, t)}. Failed: ${failed.join(', ')}. Try again, it will only go to them.`,
      ),
    });
  }
  back({ ok: t(`Pozvánka odešla ${people(sent, t)}. Odpovědi uvidíš tady v tabulce.`, `Invitation sent to ${people(sent, t)}. Answers will show here in the table.`) });
}

export async function sendInvite(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  const invite = (await listInvites()).find((i) => i.id === String(formData.get('id') || ''));
  if (!invite) back({ err: t('Host nenalezen.', 'Guest not found.') });
  const res = await sendInviteTo(invite);
  revalidatePath(PATH);
  if (!res.ok) back({ err: `${t('Pozvánku se nepodařilo odeslat', 'The invitation could not be sent')}: ${res.error}` });
  back({ ok: t(`Pozvánka odešla na ${invite.email}. Odpověď serveru: ${res.response}`, `Invitation sent to ${invite.email}. Server reply: ${res.response}`) });
}

export async function sendInviteTest() {
  const user = await requireSetkaniAdmin();
  const { t } = await adminLang();
  const mail = inviteEmail(SAMPLE_TOKEN);
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Testovací pozvánku se nepodařilo odeslat', 'The test invitation could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Ukázka pozvánky odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží. Kdyby nedorazila, mrkni do spamu.`,
      `Sample invitation sent to ${user.email}. Its buttons open a sample page, nothing is saved. If it does not arrive, check spam.`,
    ),
  });
}

// ---- Reminder ---------------------------------------------------------------

async function sendReminderTo(i: Invite) {
  // Guests who have not signed the NDA yet get a line with the link to sign it.
  const nda = (await ndaReady()) && !(await listNdas()).has(i.id);
  const res = await sendMail({ ...reminderEmail(i.token, { nda }), to: i.email });
  if (res.ok) await createAdminClient().from(TABLE).update({ reminder_sent_at: new Date().toISOString() }).eq('id', i.id);
  return res;
}

/** mode "nove": said yes and have not had the reminder. "znovu": said yes and did not confirm the reminder yet. */
export async function sendReminders(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureReady(t);
  const again = formData.get('mode') === 'znovu';
  const targets = (await listInvites()).filter(
    (i) => finalAnswer(i) === 'yes' && !i.reconfirm && (again ? Boolean(i.reminder_sent_at) : !i.reminder_sent_at),
  );
  if (targets.length === 0) {
    back({
      err: again
        ? t('Všichni, kdo připomínku dostali, už znovu odpověděli.', 'Everyone who got the reminder has already answered again.')
        : t('Všichni, kdo přijdou, už připomínku dostali.', 'Everyone coming has already had the reminder.'),
    });
  }

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendReminderTo(i);
    if (res.ok) sent += 1;
    else failed.push(`${i.email} (${res.error})`);
  }
  revalidatePath(PATH);
  if (failed.length) {
    back({
      err: t(
        `Připomínka odešla ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.`,
        `Reminder sent to ${people(sent, t)}. Failed: ${failed.join(', ')}. Try again, it will only go to them.`,
      ),
    });
  }
  back({ ok: t(`Připomínka odešla ${people(sent, t)}.`, `Reminder sent to ${people(sent, t)}.`) });
}

export async function sendReminder(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  const invite = (await listInvites()).find((i) => i.id === String(formData.get('id') || ''));
  if (!invite || finalAnswer(invite) !== 'yes') back({ err: t('Připomínka jde poslat jen těm, kdo řekli, že přijdou.', 'The reminder can only go to those who said they are coming.') });
  const res = await sendReminderTo(invite);
  revalidatePath(PATH);
  if (!res.ok) back({ err: `${t('Připomínku se nepodařilo odeslat', 'The reminder could not be sent')}: ${res.error}` });
  back({ ok: t(`Připomínka odešla na ${invite.email}.`, `Reminder sent to ${invite.email}.`) });
}

export async function sendReminderTest() {
  const user = await requireSetkaniAdmin();
  const { t } = await adminLang();
  const mail = reminderEmail(SAMPLE_TOKEN, { nda: true });
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Testovací připomínku se nepodařilo odeslat', 'The test reminder could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Ukázka připomínky odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží.`,
      `Sample reminder sent to ${user.email}. Its buttons open a sample page, nothing is saved.`,
    ),
  });
}

// --- Non-disclosure agreement ---

async function ensureNda(t: T) {
  if (!(await ndaReady())) {
    back({ err: t('Nejdřív je potřeba v Supabase spustit supabase/setkani-nda.sql (kód je níž na stránce).', 'First run supabase/setkani-nda.sql in Supabase (the code is further down the page).') });
  }
}

/** Everyone coming who has not signed yet gets the e-mail with the link to sign. */
export async function sendNdaRequests() {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureReady(t);
  await ensureNda(t);
  const [invites, ndas] = await Promise.all([listInvites(), listNdas()]);
  const targets = invites.filter((i) => finalAnswer(i) === 'yes' && !ndas.has(i.id));
  if (targets.length === 0) back({ err: t('Všichni, kdo přijdou, už dohodu podepsali.', 'Everyone coming has already signed.') });

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendMail({ ...ndaRequestEmail(i.token), to: i.email });
    if (res.ok) sent += 1;
    else failed.push(`${i.email} (${res.error})`);
  }
  if (failed.length) {
    back({
      err: t(
        `Žádost o podpis odešla ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}.`,
        `Signing request sent to ${people(sent, t)}. Failed: ${failed.join(', ')}.`,
      ),
    });
  }
  back({ ok: t(`Žádost o podpis dohody odešla ${people(sent, t)}.`, `Signing request sent to ${people(sent, t)}.`) });
}

export async function sendNdaRequest(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureNda(t);
  const invite = (await listInvites()).find((i) => i.id === String(formData.get('id') || ''));
  if (!invite || finalAnswer(invite) !== 'yes') back({ err: t('Dohodu podepisují jen ti, kdo přijdou.', 'Only guests who are coming sign the agreement.') });
  const res = await sendMail({ ...ndaRequestEmail(invite.token), to: invite.email });
  if (!res.ok) back({ err: `${t('E-mail se nepodařilo odeslat', 'The e-mail could not be sent')}: ${res.error}` });
  back({ ok: t(`Odkaz na podpis dohody odešel na ${invite.email}.`, `Signing link sent to ${invite.email}.`) });
}

export async function sendNdaRequestTest() {
  const user = await requireSetkaniAdmin();
  const { t } = await adminLang();
  const res = await sendMail({ ...ndaRequestEmail(SAMPLE_TOKEN), to: user.email });
  if (!res.ok) back({ err: `${t('Ukázku se nepodařilo odeslat', 'The sample could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Ukázka žádosti o podpis odešla na ${user.email}. Tlačítko v ní otevře ukázkovou stránku, nic se neuloží.`,
      `Sample signing request sent to ${user.email}. Its button opens a sample page, nothing is saved.`,
    ),
  });
}

// --- Thank-you after the event: discount code and the storage question ---

/** Goes to the ticked guests (everyone who was coming, minus those unticked as absent) who have not had it yet. */
export async function sendThanks(formData: FormData) {
  await requireSetkaniAdmin();
  const { t } = await adminLang();
  await ensureReady(t);
  if (!(await thanksReady())) {
    back({ err: t('Nejdřív je potřeba v Supabase spustit supabase/setkani-podekovani.sql (kód je v kroku 5).', 'First run supabase/setkani-podekovani.sql in Supabase (the code is in step 5).') });
  }
  const ticked = new Set(formData.getAll('id').map(String));
  const targets = (await listInvites()).filter((i) => ticked.has(i.id) && finalAnswer(i) === 'yes' && !i.thanks_sent_at);
  if (targets.length === 0) back({ err: t('Nikdo vybraný, nebo už všichni vybraní poděkování dostali.', 'Nobody ticked, or everyone ticked has already had it.') });

  let sent = 0;
  const failed: string[] = [];
  for (const i of targets) {
    const res = await sendMail({ ...thanksEmail(i.token), to: i.email });
    if (res.ok) {
      sent += 1;
      await createAdminClient().from(TABLE).update({ thanks_sent_at: new Date().toISOString() }).eq('id', i.id);
    } else failed.push(`${i.email} (${res.error})`);
  }
  revalidatePath(PATH);
  if (failed.length) {
    back({
      err: t(
        `Poděkování odešlo ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.`,
        `Thank-you sent to ${people(sent, t)}. Failed: ${failed.join(', ')}. Try again, it will only go to them.`,
      ),
    });
  }
  back({ ok: t(`Poděkování se slevou a otázkou odešlo ${people(sent, t)}. Odpovědi uvidíš v kroku 5.`, `Thank-you with the code and the question sent to ${people(sent, t)}. Answers show in step 5.`) });
}

export async function sendThanksTest() {
  const user = await requireSetkaniAdmin();
  const { t } = await adminLang();
  const mail = thanksEmail(SAMPLE_TOKEN);
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Ukázku se nepodařilo odeslat', 'The sample could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Ukázka poděkování odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží.`,
      `Sample thank-you sent to ${user.email}. Its buttons open a sample page, nothing is saved.`,
    ),
  });
}
