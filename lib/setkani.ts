import 'server-only';
import { createAdminClient } from './supabase/admin';
import { isSupabaseConfigured } from './env';
import { PHOTOWALK, SETKANI, SETKANI_THANKS, SITE_URL } from './config';
import { googleCalendarLink, icsFile, type CalendarEvent } from './calendar';
import { SURVEY_VERSIONS, listResponses } from './survey-data';

// Closed preview for invited guests. Two rounds: the invitation (answer on /setkani)
// and a reminder a few days before (answer again on /setkani/pripominka). The latest answer counts.

export type Answer = 'yes' | 'no';
/** odkaz = the guest filled in the form behind the shared link in the Brevo invitation. */
export type InviteSource = 'rucne' | 'photowalk' | 'dotaznik' | 'odkaz';

export type Invite = {
  id: string;
  event: string;
  name: string;
  email: string;
  source: InviteSource;
  token: string;
  invite_sent_at: string | null;
  rsvp: Answer | null;
  rsvp_at: string | null;
  reminder_sent_at: string | null;
  reconfirm: Answer | null;
  reconfirm_at: string | null;
  created_at: string;
  // From supabase/setkani-sledovani.sql; missing until that migration runs.
  invite_opened_at?: string | null;
  invite_viewed_at?: string | null;
  reminder_opened_at?: string | null;
  reminder_viewed_at?: string | null;
  // From supabase/setkani-podekovani.sql; missing until that migration runs.
  thanks_sent_at?: string | null;
  storage_pick?: StoragePick | null;
  storage_pick_at?: string | null;
};

/** Answer to the question in the thank-you e-mail: 256 GB for 5 000 Kč less, or 512 GB. */
export type StoragePick = '256' | '512';
export const isStoragePick = (v: unknown): v is StoragePick => v === '256' || v === '512';

/** First open of an e-mail (tracking image) or first visit of the guest's page from it. */
export type Seen = 'invite_opened_at' | 'invite_viewed_at' | 'reminder_opened_at' | 'reminder_viewed_at';

export const SETKANI_PATH = '/setkani';
export const SETKANI_URL = `${SITE_URL}${SETKANI_PATH}`;
export const TABLE = 'setkani_invites';

/** Token that opens both pages as a read-only sample (for the admin's test e-mails). */
export const SAMPLE_TOKEN = 'ukazka';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Link from the invitation. `v` only pre-selects a button: e-mail scanners open links, so nothing is saved on GET. */
/** Personal link to the invitation page; without a token it is the shared link to the form (for the Brevo invitation). */
export function inviteUrl(token: string, choice?: 'ano' | 'ne') {
  const params = new URLSearchParams();
  if (token) params.set('t', token);
  if (choice) params.set('v', choice);
  const q = params.toString();
  return q ? `${SETKANI_URL}?${q}` : SETKANI_URL;
}

/** Link from the reminder. */
export function reminderUrl(token: string, choice?: 'ano' | 'ne') {
  return `${SETKANI_URL}/pripominka?t=${encodeURIComponent(token)}${choice ? `&v=${choice}` : ''}`;
}

/** The answer that counts: whichever of the two was given last. */
export function finalAnswer(i: Pick<Invite, 'rsvp' | 'rsvp_at' | 'reconfirm' | 'reconfirm_at'>): Answer | null {
  if (i.reconfirm && i.reconfirm_at && (!i.rsvp_at || i.reconfirm_at >= i.rsvp_at)) return i.reconfirm;
  return i.rsvp ?? i.reconfirm ?? null;
}

/** Answers are open until the meeting starts. */
export const answersOpen = (now = new Date()) => now < new Date(SETKANI.start);

/** True once supabase/setkani.sql has run. */
export async function setkaniReady() {
  if (!isSupabaseConfigured()) return false;
  const { error } = await createAdminClient().from(TABLE).select('id').limit(1);
  return !error;
}

/** True once supabase/setkani-sledovani.sql has run. */
export async function trackingReady() {
  if (!isSupabaseConfigured()) return false;
  const { error } = await createAdminClient().from(TABLE).select('invite_opened_at').limit(1);
  return !error;
}

/** Notes the first time only; later opens leave the time alone. Silent when the token is wrong or the migration has not run. */
export async function markSeen(token: string, column: Seen) {
  if (!UUID.test(token) || !isSupabaseConfigured()) return;
  const { error } = await createAdminClient()
    .from(TABLE)
    .update({ [column]: new Date().toISOString() })
    .eq('event', SETKANI.slug)
    .eq('token', token)
    .is(column, null);
  if (error) console.warn(`setkani ${column} not saved (is supabase/setkani-sledovani.sql applied?):`, error.message);
}

/** Signing page of the non-disclosure agreement, and the signed copy as a PDF. */
export const ndaUrl = (token: string) => `${SETKANI_URL}/nda?t=${encodeURIComponent(token)}`;
export const ndaPdfUrl = (token: string) => `${SETKANI_URL}/nda/pdf?t=${encodeURIComponent(token)}`;

/** One-click answer from the thank-you e-mail. The page saves it (scanners that only fetch the link save nothing). */
export const pollUrl = (token: string, pick: StoragePick) => `${SETKANI_URL}/anketa?t=${encodeURIComponent(token)}&v=${pick}`;

/** True once supabase/setkani-podekovani.sql has run. */
export async function thanksReady() {
  if (!isSupabaseConfigured()) return false;
  const { error } = await createAdminClient().from(TABLE).select('thanks_sent_at, storage_pick').limit(1);
  return !error;
}

/** Saves the latest answer to the storage question. */
export async function saveStoragePick(token: string, pick: StoragePick) {
  if (!UUID.test(token) || !isSupabaseConfigured()) return false;
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .update({ storage_pick: pick, storage_pick_at: new Date().toISOString() })
    .eq('event', SETKANI.slug)
    .eq('token', token)
    .select('id');
  if (error) console.error('setkani storage pick not saved (is supabase/setkani-podekovani.sql applied?):', error.message);
  return !error && (data?.length ?? 0) > 0;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Said yes but did not come (SETKANI_THANKS.absent): matched by name, or by both words in the e-mail. */
export function wasAbsent(i: Pick<Invite, 'name' | 'email'>) {
  const name = plain(i.name);
  const email = plain(i.email.split('@')[0]);
  return SETKANI_THANKS.absent.some((who) => {
    const words = plain(who).split(' ');
    return name === words.join(' ') || words.every((w) => name.split(' ').includes(w)) || words.every((w) => email.includes(w));
  });
}

/** Address of the tracking image in an e-mail. */
export const pixelUrl = (token: string, kind: 'pozvanka' | 'pripominka') => `${SETKANI_URL}/otevreno.gif?t=${encodeURIComponent(token)}&k=${kind}`;

export async function listInvites(): Promise<Invite[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await createAdminClient()
    .from(TABLE)
    .select('*')
    .eq('event', SETKANI.slug)
    .order('created_at', { ascending: true });
  if (error) {
    console.error('listInvites failed (is supabase/setkani.sql applied?):', error.message);
    return [];
  }
  return (data ?? []) as Invite[];
}

export async function findInviteByEmail(email: string): Promise<Invite | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await createAdminClient().from(TABLE).select('*').eq('event', SETKANI.slug).eq('email', email.toLowerCase()).maybeSingle();
  if (error) {
    console.error('findInviteByEmail failed:', error.message);
    return null;
  }
  return (data as Invite) ?? null;
}

/** E-mail from the Brevo link (?e={{ contact.EMAIL }}). A "+" in an address arrives as a space, so it is turned back. */
export const emailFromLink = (raw: string) => raw.trim().replace(/ /g, '+').toLowerCase();

/** A single e-mail address typed into the form. */
export const isEmail = (value: string) => /^[^\s@<>,;:"'()[\]]+@[^\s@<>,;:"'()[\]]+\.[a-z]{2,}$/i.test(value);

export async function findInviteByToken(token: string): Promise<Invite | null> {
  if (!UUID.test(token) || !isSupabaseConfigured()) return null;
  const { data, error } = await createAdminClient().from(TABLE).select('*').eq('event', SETKANI.slug).eq('token', token).maybeSingle();
  if (error) {
    console.error('findInviteByToken failed (is supabase/setkani.sql applied?):', error.message);
    return null;
  }
  return (data as Invite) ?? null;
}

// ---- Guest list -------------------------------------------------------------

const EMAIL = /[^\s<>,;:"'()[\]]+@[^\s<>,;:"'()[\]]+\.[a-z]{2,}/i;

/**
 * One guest per line, in whatever form people paste: "Jana Nováková <jana@seznam.cz>", "jana@seznam.cz",
 * "jana@seznam.cz, Jana Nováková", "Jana Nováková;jana@seznam.cz" or two columns copied from a spreadsheet.
 */
export function parseGuestList(raw: string): { guests: { name: string; email: string }[]; skipped: string[] } {
  const seen = new Set<string>();
  const guests: { name: string; email: string }[] = [];
  const skipped: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const m = trimmed.match(EMAIL);
    if (!m) {
      skipped.push(trimmed.slice(0, 80));
      continue;
    }
    const email = m[0].toLowerCase();
    const name = trimmed
      .replace(m[0], ' ')
      .replace(/[<>"'\t;,|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (seen.has(email)) continue;
    seen.add(email);
    guests.push({ name, email });
  }
  return { guests, skipped };
}

/** People who had a confirmed place on the photo walk. */
export async function photowalkGuests(): Promise<{ name: string; email: string }[]> {
  if (!isSupabaseConfigured()) return [];
  const { data, error } = await createAdminClient()
    .from('photowalk_signups')
    .select('name, email, status')
    .eq('event', PHOTOWALK.slug)
    .eq('status', 'confirmed');
  if (error) {
    console.error('photowalkGuests failed:', error.message);
    return [];
  }
  return (data ?? []).map((r) => ({ name: String(r.name || ''), email: String(r.email || '').toLowerCase() })).filter((g) => EMAIL.test(g.email));
}

/** Survey respondents who said yes to a personal meeting and left an e-mail with consent. */
export async function surveyGuests(): Promise<{ name: string; email: string }[]> {
  const out = new Map<string, { name: string; email: string }>();
  for (const v of SURVEY_VERSIONS) {
    const def = v.def;
    if (!def.meeting) continue;
    const rows = (await listResponses(def.slug)) ?? [];
    for (const r of rows) {
      if (r.wants_meeting !== true) continue;
      const contact = def.meeting.contactInOpenAnswers ? String(r.open_answers?.meet_contact ?? '') : String(r.email ?? '');
      const consent = def.meeting.contactInOpenAnswers ? Boolean(r.open_answers?.meet_consent_at) : r.contact_consent;
      const m = contact.match(EMAIL);
      if (!m || !consent) continue;
      const email = m[0].toLowerCase();
      if (!out.has(email)) out.set(email, { name: '', email });
    }
  }
  return [...out.values()];
}

// ---- Date labels and calendar -----------------------------------------------

const prague = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', ...opts });

/** "neděle 20. prosince" */
export const dayLabel = () => prague({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(SETKANI.start));
/** "14:00-16:00" */
export const timeLabel = () => {
  const t = prague({ hour: 'numeric', minute: '2-digit' });
  return `${t.format(new Date(SETKANI.start))}-${t.format(new Date(SETKANI.end))}`;
};
/** "14:00" */
export const startTime = () => prague({ hour: 'numeric', minute: '2-digit' }).format(new Date(SETKANI.start));
/** "ve 14:00" / "v 10:00" (ve před dvě, tři, čtyři, dvanáct, třináct, čtrnáct, dvacet...) */
export const atStart = () => {
  const hour = Number(prague({ hour: 'numeric', hourCycle: 'h23' }).format(new Date(SETKANI.start)));
  return `${[2, 3, 4, 12, 13, 14, 20, 21, 22, 23].includes(hour) ? 've' : 'v'} ${startTime()}`;
};
/** "Neděle 20. prosince" */
export const dayLabelCap = () => dayLabel().replace(/^./, (c) => c.toUpperCase());

const ON_WEEKDAY: Record<string, string> = {
  pondělí: 'v pondělí', úterý: 'v úterý', středa: 've středu', čtvrtek: 've čtvrtek', pátek: 'v pátek', sobota: 'v sobotu', neděle: 'v neděli',
};
/** "v neděli" */
export const onWeekday = () => {
  const weekday = dayLabel().split(' ')[0];
  return ON_WEEKDAY[weekday] ?? `v ${weekday}`;
};
/** "v neděli 20. prosince" */
export const onDay = () => [onWeekday(), ...dayLabel().split(' ').slice(1)].join(' ');

const calendarEvent = (): CalendarEvent => ({
  uid: `setkani-${SETKANI.slug}`,
  title: SETKANI.title,
  start: SETKANI.start,
  end: SETKANI.end,
  location: `${SETKANI.place}, ${SETKANI.address}`,
  description:
    `Uzavřená ukázka novinek OPPO. Sraz ${atStart()} ve ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport}). ` +
    `Telefon v den akce: ${SETKANI.contactPhone}.`,
  url: SETKANI_URL,
});

export const googleCalendarUrl = () => googleCalendarLink(calendarEvent());
export const buildIcs = () => icsFile(calendarEvent());
