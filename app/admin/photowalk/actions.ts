'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePhotowalkAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { PHOTOWALK } from '@/lib/config';
import { attendanceReady, getSeatCounts, listSignups, RSVP_SAMPLE, thanksReady, type Signup } from '@/lib/photowalk';
import { confirmedEmail, reminderEmail, thanksEmail } from '@/lib/photowalk-email';
import { sendMail } from '@/lib/mail';
import { adminLang } from '@/lib/admin-lang-server';
import { confirmsDelete, type T } from '@/lib/admin-lang';

const PATH = '/admin/photowalk';

function back(params: Record<string, string>): never {
  redirect(`${PATH}?${new URLSearchParams({ ...params, n: Date.now().toString(36) }).toString()}`);
}

function refresh() {
  revalidatePath(PATH);
  revalidatePath('/photowalk');
}

async function load(id: string) {
  const supabase = createAdminClient();
  const { data } = await supabase.from('photowalk_signups').select('id, name, email, status').eq('id', id).eq('event', PHOTOWALK.slug).maybeSingle();
  return data as { id: string; name: string; email: string; status: string } | null;
}

async function sendConfirmation(id: string, email: string) {
  const mail = confirmedEmail();
  const res = await sendMail({ ...mail, to: email });
  if (res.ok) {
    await createAdminClient().from('photowalk_signups').update({ confirm_email_sent_at: new Date().toISOString() }).eq('id', id);
  }
  return res;
}

export async function confirmSignup(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const signup = await load(String(formData.get('id') || ''));
  if (!signup) back({ err: t('Přihláška nenalezena.', 'Sign-up not found.') });
  if (signup.status === 'confirmed') back({ err: t(`${signup.name} už potvrzené místo má.`, `${signup.name} already has a confirmed place.`) });

  const counts = await getSeatCounts();
  if (counts.confirmed >= PHOTOWALK.capacity) {
    back({
      err: t(
        `Všech ${PHOTOWALK.capacity} míst je potvrzených. Nejdřív někomu místo uvolni, nebo zvyš kapacitu v lib/config.ts.`,
        `All ${PHOTOWALK.capacity} places are confirmed. Free someone's place first, or raise the capacity in lib/config.ts.`,
      ),
    });
  }

  const fresh = (await attendanceReady()) ? { attendance: null, attendance_at: null, reminder_sent_at: null } : {};
  const { error } = await createAdminClient()
    .from('photowalk_signups')
    .update({ status: 'confirmed', confirmed_at: new Date().toISOString(), ...fresh })
    .eq('id', signup.id);
  if (error) back({ err: `${t('Uložení se nepovedlo', 'Saving failed')}: ${error.message}` });

  const res = await sendConfirmation(signup.id, signup.email);
  refresh();
  if (!res.ok) back({ err: t(`${signup.name} má potvrzené místo, ale e-mail se nepodařilo odeslat: ${res.error}`, `${signup.name} has a confirmed place, but the e-mail could not be sent: ${res.error}`) });
  back({
    ok: t(
      `${signup.name} má potvrzené místo, potvrzovací e-mail odešel na ${signup.email}. Odpověď serveru: ${res.response}`,
      `${signup.name} has a confirmed place, the confirmation e-mail went to ${signup.email}. Server reply: ${res.response}`,
    ),
  });
}

export async function resendConfirmation(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const signup = await load(String(formData.get('id') || ''));
  if (!signup || signup.status !== 'confirmed') back({ err: t('E-mail jde poslat znovu jen potvrzeným.', 'The e-mail can only be resent to confirmed people.') });
  const res = await sendConfirmation(signup.id, signup.email);
  refresh();
  if (!res.ok) back({ err: `${t('E-mail se nepodařilo odeslat', 'The e-mail could not be sent')}: ${res.error}` });
  back({ ok: t(`Potvrzení odešlo znovu na ${signup.email}. Odpověď serveru: ${res.response}`, `The confirmation went again to ${signup.email}. Server reply: ${res.response}`) });
}

export async function setSignupStatus(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const signup = await load(String(formData.get('id') || ''));
  const status = String(formData.get('status') || '');
  if (!signup) back({ err: t('Přihláška nenalezena.', 'Sign-up not found.') });
  if (status !== 'pending' && status !== 'declined') back({ err: t('Neznámý stav.', 'Unknown status.') });
  await createAdminClient()
    .from('photowalk_signups')
    .update({ status, confirmed_at: null })
    .eq('id', signup.id);
  refresh();
  back({
    ok: status === 'pending' ? t(`${signup.name} je zpátky mezi čekajícími.`, `${signup.name} is back among those waiting.`) : t(`${signup.name} je mezi odmítnutými.`, `${signup.name} is now declined.`),
  });
}

export async function deleteSignup(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const signup = await load(String(formData.get('id') || ''));
  if (!signup) back({ err: t('Přihláška nenalezena.', 'Sign-up not found.') });
  if (!confirmsDelete(formData.get('confirm'))) back({ err: t('Pro smazání napiš do políčka „ano“.', 'To delete, type "yes" into the box.') });
  await createAdminClient().from('photowalk_signups').delete().eq('id', signup.id);
  refresh();
  back({ ok: t(`Přihláška od ${signup.name} je smazaná.`, `The sign-up from ${signup.name} is deleted.`) });
}

/** Sends the real confirmation e-mail to the signed-in admin, to check the SMTP setup. */
export async function sendTestEmail() {
  const user = await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const mail = confirmedEmail();
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Testovací e-mail se nepodařilo odeslat', 'The test e-mail could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Testovací e-mail odešel na ${user.email}. Odpověď serveru: ${res.response}. Kdyby do pár minut nedorazil, mrkni do spamu.`,
      `The test e-mail went to ${user.email}. Server reply: ${res.response}. If it does not arrive within a few minutes, check spam.`,
    ),
  });
}

// ---- Reminder before the walk ----------------------------------------------

const people = (n: number, t: T) => t(n === 1 ? '1 účastníkovi' : `${n} účastníkům`, n === 1 ? '1 participant' : `${n} participants`);

async function sendReminderTo(s: Signup) {
  const res = await sendMail({ ...reminderEmail(s.rsvp_token!), to: s.email });
  if (res.ok) await createAdminClient().from('photowalk_signups').update({ reminder_sent_at: new Date().toISOString() }).eq('id', s.id);
  return res;
}

/** mode "nove": confirmed who have not had the reminder yet. mode "znovu": everyone confirmed who has not answered. */
export async function sendReminders(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  if (!(await attendanceReady())) back({ err: t('Nejdřív je potřeba v Supabase spustit supabase/photowalk-ucast.sql.', 'First run supabase/photowalk-ucast.sql in Supabase.') });
  const again = formData.get('mode') === 'znovu';
  const targets = (await listSignups()).filter(
    (s) => s.status === 'confirmed' && !s.attendance && s.rsvp_token && (again || !s.reminder_sent_at),
  );
  if (targets.length === 0) back({ err: again ? t('Všichni potvrzení už odpověděli.', 'Everyone confirmed has already answered.') : t('Všichni potvrzení už připomínku dostali.', 'Everyone confirmed has already had the reminder.') });

  let sent = 0;
  const failed: string[] = [];
  for (const s of targets) {
    const res = await sendReminderTo(s);
    if (res.ok) sent += 1;
    else failed.push(`${s.name} (${res.error})`);
  }
  refresh();
  if (failed.length) back({ err: t(`Připomínka odešla ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}`, `Reminder sent to ${people(sent, t)}. Failed: ${failed.join(', ')}`) });
  back({ ok: t(`Připomínka odešla ${people(sent, t)}. Odpovědi uvidíš tady ve sloupci Stav.`, `Reminder sent to ${people(sent, t)}. Answers will show here in the Status column.`) });
}

export async function sendReminder(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const id = String(formData.get('id') || '');
  const signup = (await listSignups()).find((s) => s.id === id);
  if (!signup || signup.status !== 'confirmed' || !signup.rsvp_token) back({ err: t('Připomínka jde poslat jen potvrzeným.', 'The reminder can only go to confirmed people.') });
  const res = await sendReminderTo(signup);
  refresh();
  if (!res.ok) back({ err: `${t('Připomínku se nepodařilo odeslat', 'The reminder could not be sent')}: ${res.error}` });
  back({ ok: t(`Připomínka odešla na ${signup.email}.`, `Reminder sent to ${signup.email}.`) });
}

/** The reminder to the signed-in admin; its buttons open a sample page that saves nothing. */
export async function sendReminderTest() {
  const user = await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const mail = reminderEmail(RSVP_SAMPLE);
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Testovací připomínku se nepodařilo odeslat', 'The test reminder could not be sent')}: ${res.error}` });
  back({
    ok: t(
      `Ukázka připomínky odešla na ${user.email}. Tlačítka v ní otevřou ukázkovou stránku, nic se neuloží.`,
      `Sample reminder sent to ${user.email}. Its buttons open a sample page, nothing is saved.`,
    ),
  });
}

// ---- Thank-you e-mail after the walk ---------------------------------------

/** One code per line; a single line means everyone gets the same code. */
function parseCodes(raw: FormDataEntryValue | null) {
  const codes = String(raw || '')
    .split(/[\n,;]+/)
    .map((c) => c.replace(/\s+/g, ''))
    .filter(Boolean);
  return [...new Set(codes)];
}

const validUntilOf = (formData: FormData) => String(formData.get('valid') || '').trim().slice(0, 40) || undefined;

/** Everyone still confirmed after the walk gets the thank-you once; a second click only reaches those it has not reached yet. */
export async function sendThanks(formData: FormData) {
  await requirePhotowalkAdmin();
  const { t } = await adminLang();
  if (!(await thanksReady())) back({ err: t('Nejdřív je potřeba v Supabase spustit supabase/photowalk-podekovani.sql.', 'First run supabase/photowalk-podekovani.sql in Supabase.') });
  const codes = parseCodes(formData.get('codes'));
  if (codes.length === 0) back({ err: t('Napiš slevový kód, který má v e-mailu být.', 'Enter the discount code for the e-mail.') });
  if (codes.some((c) => c.length > 64)) back({ err: t('Některý kód je moc dlouhý. Každý kód dej na samostatný řádek.', 'A code is too long. Put each code on its own line.') });
  const validUntil = validUntilOf(formData);

  const all = await listSignups();
  const targets = all.filter((s) => s.status === 'confirmed' && !s.thanks_sent_at);
  if (targets.length === 0) back({ err: t('Poděkování už dostali všichni potvrzení.', 'Everyone confirmed has already had the thank-you.') });

  // With several codes everyone gets their own one, skipping codes that already went out.
  const used = new Set(all.map((s) => s.discount_code).filter(Boolean));
  const pool = codes.length === 1 ? codes : codes.filter((c) => !used.has(c));
  if (codes.length > 1 && pool.length < targets.length) {
    back({
      err: t(
        `Kódů je málo: ${pool.length} nepoužitých na ${targets.length} lidí. Doplň je, nebo nech jeden kód pro všechny.`,
        `Not enough codes: ${pool.length} unused for ${targets.length} people. Add more, or use one code for everyone.`,
      ),
    });
  }

  const supabase = createAdminClient();
  let sent = 0;
  const failed: string[] = [];
  for (const [i, s] of targets.entries()) {
    const code = codes.length === 1 ? codes[0] : pool[i];
    const res = await sendMail({ ...thanksEmail(code, validUntil), to: s.email });
    if (res.ok) {
      sent += 1;
      await supabase.from('photowalk_signups').update({ thanks_sent_at: new Date().toISOString(), discount_code: code }).eq('id', s.id);
    } else failed.push(`${s.name} (${res.error})`);
  }
  refresh();
  if (failed.length) {
    back({
      err: t(
        `Poděkování odešlo ${people(sent, t)}. Nepodařilo se: ${failed.join(', ')}. Zkus to znovu, odejde jen jim.`,
        `Thank-you sent to ${people(sent, t)}. Failed: ${failed.join(', ')}. Try again, it will only go to them.`,
      ),
    });
  }
  back({ ok: t(`Poděkování se slevovým kódem odešlo ${people(sent, t)}.`, `Thank-you with the discount code sent to ${people(sent, t)}.`) });
}

export async function sendThanksTest(formData: FormData) {
  const user = await requirePhotowalkAdmin();
  const { t } = await adminLang();
  const code = parseCodes(formData.get('codes'))[0] || PHOTOWALK.thanks.code;
  const mail = thanksEmail(code, validUntilOf(formData));
  const res = await sendMail({ ...mail, subject: `[TEST] ${mail.subject}`, to: user.email });
  if (!res.ok) back({ err: `${t('Ukázku poděkování se nepodařilo odeslat', 'The sample thank-you could not be sent')}: ${res.error}` });
  back({ ok: t(`Ukázka poděkování s kódem ${code} odešla na ${user.email}.`, `Sample thank-you with code ${code} sent to ${user.email}.`) });
}
