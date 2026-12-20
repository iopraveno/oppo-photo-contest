import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSetkaniAdmin } from '@/lib/auth';
import PageHead from '@/components/admin/PageHead';
import { SETKANI, SETKANI_THANKS } from '@/lib/config';
import { atStart, finalAnswer, listInvites, SAMPLE_TOKEN, setkaniReady, thanksReady, trackingReady, wasAbsent, type Answer, type Invite } from '@/lib/setkani';
import { inviteEmail, reminderEmail, thanksEmail } from '@/lib/setkani-email';
import { listNdas, ndaReady, type NdaSummary } from '@/lib/nda/store';
import { NDA } from '@/lib/nda/text';
import { adminLang } from '@/lib/admin-lang-server';
import type { AdminDates, T } from '@/lib/admin-lang';
import { isMailConfigured, mailSetupSummary } from '@/lib/mail';
import {
  addGuests,
  deleteInvite,
  importGuests,
  markAnswer,
  sendInvite,
  sendInvites,
  sendInviteTest,
  sendReminder,
  sendReminders,
  sendNdaRequest,
  sendNdaRequests,
  sendNdaRequestTest,
  sendReminderTest,
  sendThanks,
  sendThanksTest,
} from './actions';
import SubmitButton from '@/components/SubmitButton';
import Flash from '@/components/admin/Flash';

export const dynamic = 'force-dynamic';
// Sending to everyone goes one e-mail at a time over SMTP.
export const maxDuration = 60;
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Ukázka novinek: hosté', 'Product preview: guests'), robots: { index: false, follow: false } };
}

type Search = Promise<{ ok?: string; err?: string; n?: string }>;

type L = { t: T; d: AdminDates };
const source = (s: string, t: T) =>
  ({ rucne: t('ručně', 'manual'), photowalk: 'photo walk', dotaznik: t('dotazník', 'survey'), odkaz: t('přes odkaz', 'via link') })[s] ?? s;

const MIGRATION = `create extension if not exists pgcrypto;
create table if not exists public.setkani_invites (
  id               uuid primary key default gen_random_uuid(),
  event            text not null,
  name             text not null default '',
  email            text not null,
  source           text not null default 'rucne',
  token            uuid not null default gen_random_uuid(),
  invite_sent_at   timestamptz,
  rsvp             text check (rsvp in ('yes', 'no')),
  rsvp_at          timestamptz,
  reminder_sent_at timestamptz,
  reconfirm        text check (reconfirm in ('yes', 'no')),
  reconfirm_at     timestamptz,
  created_at       timestamptz not null default now(),
  unique (event, email)
);
create unique index if not exists setkani_invites_token_idx on public.setkani_invites (token);
create index if not exists setkani_invites_event_idx on public.setkani_invites (event, created_at);
alter table public.setkani_invites enable row level security;
revoke all on public.setkani_invites from anon, authenticated;`;

const NDA_SQL = `create table if not exists public.setkani_nda (
  invite_id   uuid primary key references public.setkani_invites(id) on delete cascade,
  name        text not null,
  birth_date  date not null,
  email       text not null,
  place       text not null,
  signature   text not null,
  signed_at   timestamptz not null default now(),
  ip          text,
  user_agent  text,
  doc_version text not null,
  doc_hash    text not null
);

alter table public.setkani_nda enable row level security;
revoke all on public.setkani_nda from anon, authenticated;`;

const THANKS_SQL = `alter table public.setkani_invites
  add column if not exists thanks_sent_at  timestamptz,
  add column if not exists storage_pick    text check (storage_pick in ('256', '512')),
  add column if not exists storage_pick_at timestamptz;`;

const TRACKING_SQL = `alter table public.setkani_invites
  add column if not exists invite_opened_at   timestamptz,
  add column if not exists invite_viewed_at   timestamptz,
  add column if not exists reminder_opened_at timestamptz,
  add column if not exists reminder_viewed_at timestamptz;`;

/** Under the send time: when the e-mail was first opened and when the guest first opened their page. */
function Seen({ opened, viewed, answered, t, d }: { opened?: string | null; viewed?: string | null; answered: boolean } & L) {
  const lines = [
    opened ? `${t('e-mail otevřen', 'e-mail opened')} ${d.stamp(opened)}` : answered ? '' : t('e-mail neotevřen', 'e-mail not opened'),
    viewed ? `${t('stránka otevřena', 'page opened')} ${d.stamp(viewed)}` : '',
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <span className={opened || viewed ? 'muted' : undefined} style={{ display: 'block', marginTop: 4, lineHeight: 1.45, ...(opened || viewed ? {} : { color: '#b4472a' }) }}>
      {lines.map((l, n) => <span key={n} style={{ display: 'block' }}>{l}</span>)}
    </span>
  );
}

function AnswerBadge({ value, at, empty, t, d }: { value: Answer | null; at: string | null; empty: string } & L) {
  if (!value) return <span className="att att-none">{empty}</span>;
  return (
    <span className="small">
      <span className={`att ${value === 'yes' ? 'att-yes' : 'att-no'}`}>{value === 'yes' ? t('Přijde', 'Coming') : t('Nepřijde', 'Not coming')}</span>
      <br />
      <span className="muted">{d.stamp(at)}</span>
    </span>
  );
}

function Row({ i, t, d, tracking, nda, ndaOn }: { i: Invite; tracking: boolean; nda?: NdaSummary; ndaOn: boolean } & L) {
  const final = finalAnswer(i);
  // Guests from the Brevo link got no tracking image, and they obviously saw the e-mail.
  const tracked = tracking && i.source !== 'odkaz';
  const noAnswer = t('Bez odpovědi', 'No answer');
  return (
    <tr className={final === 'no' ? 'is-hidden' : undefined}>
      <td>
        <strong>{i.name || <span className="muted">{t('bez jména', 'no name')}</span>}</strong>
        <div className="small"><a href={`mailto:${i.email}`}>{i.email}</a></div>
        <span className="badge" style={{ marginLeft: 0 }}>{source(i.source, t)}</span>
      </td>
      <td className="small" style={{ whiteSpace: 'nowrap' }}>
        {i.invite_sent_at ? d.stamp(i.invite_sent_at) : <strong>{t('neodešla', 'not sent')}</strong>}
        {tracked && i.invite_sent_at && <Seen opened={i.invite_opened_at} viewed={i.invite_viewed_at} answered={Boolean(i.rsvp)} t={t} d={d} />}
      </td>
      <td><AnswerBadge value={i.rsvp} at={i.rsvp_at} empty={i.invite_sent_at ? noAnswer : '-'} t={t} d={d} /></td>
      <td className="small" style={{ whiteSpace: 'nowrap' }}>
        {i.reminder_sent_at ? d.stamp(i.reminder_sent_at) : <span className="muted">-</span>}
        {tracking && i.reminder_sent_at && <Seen opened={i.reminder_opened_at} viewed={i.reminder_viewed_at} answered={Boolean(i.reconfirm)} t={t} d={d} />}
      </td>
      <td><AnswerBadge value={i.reconfirm} at={i.reconfirm_at} empty={i.reminder_sent_at ? noAnswer : '-'} t={t} d={d} /></td>
      <td>
        {final === 'yes' ? (
          <span className="att att-yes">{t('Přijde', 'Coming')}</span>
        ) : final === 'no' ? (
          <span className="att att-no">{t('Nepřijde', 'Not coming')}</span>
        ) : (
          <span className="att att-none">?</span>
        )}
      </td>
      {ndaOn && (
        <td className="small" style={{ whiteSpace: 'nowrap' }}>
          {nda ? (
            <>
              <span className="att att-yes">{t('Podepsáno', 'Signed')}</span>
              <br />
              <span className="muted">{d.stamp(nda.signed_at)}</span>
              <br />
              <a href={`/admin/setkani/nda?id=${i.id}`} target="_blank" rel="noopener noreferrer">PDF</a>
            </>
          ) : final === 'yes' ? (
            <span style={{ color: '#b4472a' }}>{t('nepodepsáno', 'not signed')}</span>
          ) : (
            <span className="muted">-</span>
          )}
        </td>
      )}
      <td>
        <div className="row-actions">
          <form action={sendInvite}>
            <input type="hidden" name="id" value={i.id} />
            <SubmitButton className="btn btn-ghost btn-small">{i.invite_sent_at ? t('Pozvánku znovu', 'Invite again') : t('Poslat pozvánku', 'Send invitation')}</SubmitButton>
          </form>
          {final === 'yes' && !i.reconfirm && (
            <form action={sendReminder}>
              <input type="hidden" name="id" value={i.id} />
              <SubmitButton className="btn btn-ghost btn-small">{i.reminder_sent_at ? t('Připomenout znovu', 'Remind again') : t('Poslat připomínku', 'Send reminder')}</SubmitButton>
            </form>
          )}
          {ndaOn && final === 'yes' && !nda && (
            <form action={sendNdaRequest}>
              <input type="hidden" name="id" value={i.id} />
              <SubmitButton className="btn btn-ghost btn-small">{t('Poslat odkaz na NDA', 'Send NDA link')}</SubmitButton>
            </form>
          )}
          {final !== 'yes' && (
            <form action={markAnswer}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="answer" value="yes" />
              <SubmitButton className="btn btn-ghost btn-small" title={t('Když se ozval(a) telefonem nebo osobně', 'When they answered by phone or in person')}>{t('Označit: přijde', 'Mark: coming')}</SubmitButton>
            </form>
          )}
          {final !== 'no' && (
            <form action={markAnswer}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="answer" value="no" />
              <SubmitButton className="btn btn-ghost btn-small" title={t('Když se omluvil(a) telefonem nebo osobně', 'When they cancelled by phone or in person')}>{t('Označit: nepřijde', 'Mark: not coming')}</SubmitButton>
            </form>
          )}
          <form action={deleteInvite} className="row-actions">
            <input type="hidden" name="id" value={i.id} />
            <input name="confirm" className="input" placeholder={t('ano', 'yes')} style={{ width: 56, minHeight: 38 }} aria-label={t('Potvrzení smazání', 'Confirm delete')} />
            <SubmitButton className="btn btn-ghost btn-small">{t('Smazat', 'Delete')}</SubmitButton>
          </form>
        </div>
      </td>
    </tr>
  );
}

export default async function SetkaniAdmin({ searchParams }: { searchParams: Search }) {
  const user = await requireSetkaniAdmin();
  const mail = mailSetupSummary();
  const { ok, err, n } = await searchParams;
  const { t, d } = await adminLang();
  const ready = await setkaniReady();
  const tracking = ready && (await trackingReady());
  const ndaOn = ready && (await ndaReady());
  const ndas = ndaOn ? await listNdas() : new Map<string, NdaSummary>();
  const all = ready ? await listInvites() : [];

  const notInvited = all.filter((i) => !i.invite_sent_at).length;
  const invited = all.filter((i) => i.invite_sent_at);
  const coming = all.filter((i) => finalAnswer(i) === 'yes');
  const ndaSigned = coming.filter((i) => ndas.has(i.id)).length;
  const ndaMissing = ndaOn ? coming.length - ndaSigned : 0;
  const notComing = all.filter((i) => finalAnswer(i) === 'no').length;
  const noAnswer = invited.filter((i) => !finalAnswer(i)).length;
  const toRemind = coming.filter((i) => !i.reminder_sent_at && !i.reconfirm).length;
  const remindedNoAnswer = coming.filter((i) => i.reminder_sent_at && !i.reconfirm).length;
  const reconfirmed = coming.filter((i) => i.reconfirm === 'yes').length;
  const cancelledAfterReminder = all.filter((i) => i.reconfirm === 'no' && finalAnswer(i) === 'no').length;
  // Tracking only covers invitations sent from here (the Brevo link has no tracking image).
  const tracked = invited.filter((i) => i.source !== 'odkaz');
  const openedInvite = tracked.filter((i) => i.invite_opened_at).length;
  const viewedInvite = tracked.filter((i) => i.invite_viewed_at).length;
  const silent = tracked.filter((i) => !i.invite_opened_at && !i.invite_viewed_at && !finalAnswer(i)).length;
  const reminded = all.filter((i) => i.reminder_sent_at);
  const openedReminder = reminded.filter((i) => i.reminder_opened_at).length;
  const notifyTeam = Boolean((process.env.SETKANI_NOTIFY_EMAILS || process.env.PHOTOWALK_NOTIFY_EMAILS || '').trim());
  const started = new Date() >= new Date(SETKANI.start);
  // The e-mails stay Czech; the admin quotes their real subject.
  const reminderSubject = reminderEmail(SAMPLE_TOKEN).subject;
  const thanksSubject = thanksEmail(SAMPLE_TOKEN).subject;
  const thanksOn = ready && (await thanksReady());
  const thanksSent = coming.filter((i) => i.thanks_sent_at).length;
  const toThank = coming.filter((i) => !i.thanks_sent_at && !wasAbsent(i)).length;
  const pick256 = coming.filter((i) => i.storage_pick === '256').length;
  const pick512 = coming.filter((i) => i.storage_pick === '512').length;
  const inviteSubject = inviteEmail('').subject;

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead
          title={t(SETKANI.title, 'Private preview of OPPO new products')}
          activity="setkani"
          meta={<span>{d.day(SETKANI.start)}, {d.range(SETKANI.start, SETKANI.end)}, {SETKANI.place}, {SETKANI.address}</span>}
          links={
            <>
              <a className="btn btn-ghost btn-small" href="/setkani?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka pozvánky', 'Sample invitation page')} ↗</a>
              <a className="btn btn-ghost btn-small" href="/setkani/pripominka?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka připomínky', 'Sample reminder page')} ↗</a>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=setkani">{t('Export hostů (CSV)', 'Export guests (CSV)')}</a>
            </>
          }
        >
          {t(
            'Hosté dostanou pozvánku s osobním odkazem na skrytou stránku, kde jedním klepnutím odpoví. Pár dní před akcí pošleš připomínku těm, kdo řekli ano, a ti potvrdí ještě jednou. Platí vždy poslední odpověď.',
            'Guests get an invitation with a personal link to a hidden page where they answer with one tap. A few days before the event you send a reminder to those who said yes, and they confirm once more. The latest answer always counts.',
          )}
        </PageHead>

        <Flash key={n} ok={ok} err={err} closeLabel={t('Zavřít', 'Close')} />
        {!isMailConfigured() && (
          <p className="alert alert-err">
            {t(
              'E-maily se zatím neposílají: na Vercelu chybí SMTP_HOST, SMTP_USER a SMTP_PASS (viz README, sekce Photo walk).',
              'E-mails are not being sent yet: SMTP_HOST, SMTP_USER and SMTP_PASS are missing on Vercel (see the README, Photo walk section).',
            )}
          </p>
        )}
        {started && <p className="alert alert-info">{t('Akce už začala. Stránky z e-mailů teď hostům odpovědi neukládají.', 'The event has started. The pages from the e-mails no longer save answers.')}</p>}

        {!ready ? (
          <div className="alert alert-err">
            {t(
              'Jednou je potřeba v Supabase (SQL Editor → New query) spustit tenhle kód. Je i v repu jako supabase/setkani.sql.',
              'Run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/setkani.sql.',
            )}
            <pre className="pw-sql">{MIGRATION}</pre>
          </div>
        ) : (
          <>
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
              <p className="small" style={{ margin: 0 }}>
                <strong>E-mail:</strong> {mail.host}:{mail.port} | {t('odesílatel', 'sender')} <code>{mail.from}</code> | {t('heslo', 'password')}{' '}
                {mail.passLength ? t('nastavené', 'set') : <strong>{t('chybí', 'missing')}</strong>}
              </p>
              <p className="small muted" style={{ margin: 0 }}>
                {notifyTeam
                  ? t(
                      'Když si někdo odpověď rozmyslí, přijde upozornění na adresy ze SETKANI_NOTIFY_EMAILS (nebo PHOTOWALK_NOTIFY_EMAILS).',
                      'When someone changes their answer, a notice goes to the addresses in SETKANI_NOTIFY_EMAILS (or PHOTOWALK_NOTIFY_EMAILS).',
                    )
                  : t(
                      'Upozornění na změny odpovědí se neposílají (chybí SETKANI_NOTIFY_EMAILS). Sleduj tenhle přehled.',
                      'Notices about changed answers are not sent (SETKANI_NOTIFY_EMAILS is missing). Keep an eye on this page.',
                    )}
              </p>
            </div>

            {!tracking && (
              <div className="alert alert-info">
                {t(
                  'Pro sledování, kdo pozvánku a připomínku otevřel, je potřeba jednou spustit v Supabase (SQL Editor → New query) tenhle kód. Je i v repu jako supabase/setkani-sledovani.sql. Do té doby všechno ostatní funguje, jen se otevření nezapisují.',
                  'To see who opened the invitation and the reminder, run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/setkani-sledovani.sql. Everything else works meanwhile; opens are just not recorded.',
                )}
                <pre className="pw-sql">{TRACKING_SQL}</pre>
              </div>
            )}

            <div className="card">
              <div className="stats">
                <div className="stat"><div className="stat-num">{all.length}</div><div className="muted">{t('hostů v seznamu', 'guests on the list')}</div></div>
                <div className="stat"><div className="stat-num">{invited.length}</div><div className="muted">{t('pozvánka odešla', 'invitation sent')}</div></div>
                <div className="stat"><div className="stat-num">{coming.length}</div><div className="muted">{t('přijde', 'coming')}</div></div>
                <div className="stat"><div className="stat-num">{notComing}</div><div className="muted">{t('nepřijde', 'not coming')}</div></div>
                <div className="stat"><div className="stat-num">{noAnswer}</div><div className="muted">{t('bez odpovědi', 'no answer')}</div></div>
                <div className="stat"><div className="stat-num">{reconfirmed} / {coming.length}</div><div className="muted">{t('potvrdilo i připomínku', 'confirmed the reminder too')}</div></div>
              </div>
              {coming.length > 0 && (
                <p className="small muted" style={{ marginTop: 16 }}>
                  {t('E-maily těch, kdo přijdou (pro hromadnou zprávu do skryté kopie):', 'E-mails of those coming (for a group message in Bcc):')} <code style={{ userSelect: 'all' }}>{coming.map((i) => i.email).join(', ')}</code>
                </p>
              )}
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('1. Hosté', '1. Guests')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  'Každého hosta na samostatný řádek. Stačí e-mail, jméno je nepovinné a vidíš ho jen ty. Funguje „Jana Nováková <jana@seznam.cz>“, „jana@seznam.cz, Jana Nováková“ i dva sloupce zkopírované z tabulky. Kdo už v seznamu je, ten se přeskočí.',
                  'One guest per line. An e-mail is enough; the name is optional and only you see it. "Jana Nováková <jana@seznam.cz>", "jana@seznam.cz, Jana Nováková" and two columns copied from a spreadsheet all work. Anyone already on the list is skipped.',
                )}
              </p>
              <form action={addGuests} style={{ marginTop: 14, display: 'grid', gap: 10 }}>
                <textarea name="list" rows={6} className="input" placeholder={'Jana Nováková <jana@seznam.cz>\npetr@gmail.com, Petr Svoboda'} style={{ width: '100%', fontFamily: 'inherit' }} />
                <div className="row-actions">
                  <SubmitButton className="btn btn-black btn-small">{t('Přidat do seznamu', 'Add to the list')}</SubmitButton>
                </div>
              </form>
              <div className="row-actions" style={{ marginTop: 14 }}>
                <form action={importGuests}>
                  <input type="hidden" name="from" value="photowalk" />
                  <SubmitButton className="btn btn-ghost btn-small">{t('Přidat účastníky photo walku', 'Add photo walk participants')}</SubmitButton>
                </form>
                <form action={importGuests}>
                  <input type="hidden" name="from" value="dotaznik" />
                  <SubmitButton className="btn btn-ghost btn-small">{t('Přidat zájemce o setkání z dotazníků', 'Add survey respondents who want to meet')}</SubmitButton>
                </form>
              </div>
              <p className="small muted" style={{ margin: '8px 0 0' }}>
                {t(
                  'Z dotazníků se přidají jen ti, kdo u setkání odpověděli „Ano“ a nechali e-mail se souhlasem.',
                  'From the surveys, only those who answered "Yes" to the meeting and left an e-mail with consent are added.',
                )}
              </p>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('2. Pozvánka', '2. Invitation')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  'E-mail „Pozvánka: novinky OPPO, které ještě nikdo neviděl“ s tlačítky Ano, přijdu / Nemůžu. Novinky v něm nejsou pojmenované, jen že jde o něco, co zatím nikdo neviděl. Každý host dostane svůj odkaz, takže pozvánku nikomu nepřeposílej.',
                  'The e-mail "Pozvánka: novinky OPPO, které ještě nikdo neviděl" (Invitation: OPPO news nobody has seen yet) with the buttons Ano, přijdu / Nemůžu (Yes, I\'ll come / I can\'t). The products are not named, only that nobody has seen them yet. Each guest gets their own link, so do not forward the invitation.',
                )}
              </p>
              {tracking && tracked.length > 0 && (
                <>
                  <div className="stats" style={{ marginTop: 18 }}>
                    <div className="stat"><div className="stat-num">{openedInvite} / {tracked.length}</div><div className="muted">{t('otevřelo pozvánku', 'opened the invitation')}</div></div>
                    <div className="stat"><div className="stat-num">{viewedInvite}</div><div className="muted">{t('otevřelo stránku z odkazu', 'opened their page')}</div></div>
                    <div className="stat"><div className="stat-num">{silent}</div><div className="muted">{t('nic neotevřelo ani neodpovědělo', 'opened nothing, no answer')}</div></div>
                  </div>
                  <p className="small muted" style={{ margin: '10px 0 0', maxWidth: '62em' }}>
                    {t(
                      'Otevření je orientační: iPhone a Mail na Macu načítají obrázky předem, takže se e-mail může ukázat jako otevřený, i když ho host neviděl. Outlook je naopak často blokuje. Firemní bezpečnostní skenery můžou otevřít i stránku. Jistá je jen odpověď.',
                      'Opens are a rough guide: iPhone and Mac Mail load images in advance, so an e-mail can show as opened when the guest never saw it, while Outlook often blocks them. Company security scanners can open the page too. Only the answer is certain.',
                    )}
                  </p>
                </>
              )}
              <div className="row-actions" style={{ marginTop: 16 }}>
                <form action={sendInvites}>
                  <input type="hidden" name="mode" value="nove" />
                  <SubmitButton className="btn btn-black btn-small" disabled={notInvited === 0}>
                    {t('Poslat pozvánku', 'Send invitation')}{notInvited ? ` (${notInvited})` : ''}
                  </SubmitButton>
                </form>
                <form action={sendInvites}>
                  <input type="hidden" name="mode" value="znovu" />
                  <SubmitButton className="btn btn-ghost btn-small" disabled={noAnswer === 0}>
                    {t('Znovu všem bez odpovědi', 'Again to everyone without an answer')}{noAnswer ? ` (${noAnswer})` : ''}
                  </SubmitButton>
                </form>
                <form action={sendInviteTest}>
                  <SubmitButton className="btn btn-ghost btn-small">{t('Ukázku na', 'Sample to')} {user.email}</SubmitButton>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka stránky', 'Sample page')}</a>
              </div>

              <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid rgba(20, 20, 20, 0.1)' }}>
                <h3 style={{ fontSize: 17, margin: '0 0 6px' }}>{t('Nebo přes Brevo', 'Or through Brevo')}</h3>
                <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                  {t(
                    'Stejná pozvánka bez osobních tokenů: Brevo do odkazů samo doplní e-mail kontaktu ({{ contact.EMAIL }}), takže host jen jednou klepne a nic nevyplňuje. Objeví se tady sám se štítkem „přes odkaz“, hosty předem přidávat nemusíš. Kdo řekne ano, tomu hned přijde potvrzení s osobním odkazem a připomínku mu pak pošleš odsud. HTML vlož v Brevu do editoru vlastního kódu, odkaz na odhlášení v něm už je.',
                    'The same invitation without personal tokens: Brevo fills the contact\'s e-mail into the links ({{ contact.EMAIL }}), so guests just tap once and fill in nothing. They show up here on their own, marked "via link"; no need to add them first. Whoever says yes gets a confirmation with their personal link straight away, and you send the reminder from here. Paste the HTML into Brevo\'s custom-code editor; the unsubscribe link is already in it.',
                  )}
                </p>
                <p className="small" style={{ margin: '10px 0 0' }}>
                  {t('Předmět', 'Subject')}: <code>{inviteSubject}</code>
                </p>
                <div className="row-actions" style={{ marginTop: 12 }}>
                  <a className="btn btn-black btn-small" href="/admin/setkani/brevo">{t('Stáhnout HTML pro Brevo', 'Download HTML for Brevo')}</a>
                  <a className="btn btn-ghost btn-small" href={`/setkani?e=${encodeURIComponent(user.email)}&v=ano`} target="_blank" rel="noopener noreferrer">
                    {t('Stránka z odkazu', 'Page from the link')} ↗
                  </a>
                </div>
                <p className="small muted" style={{ margin: '8px 0 0' }}>
                  {t('Stránka je ostrá: odpověď se uloží k tvému e-mailu do seznamu.', 'The page is live: an answer is saved to the list under your e-mail.')}
                </p>
              </div>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('3. Připomínka', '3. Reminder')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  `Pár dní před akcí. Odejde jen těm, kdo řekli, že přijdou: „${reminderSubject}“ s tlačítky Ano, přijdu / Nakonec nemůžu, adresou a telefonem ${SETKANI.contactPhone}. Sraz ${atStart()}.`,
                  `A few days before the event. It only goes to those who said they are coming: "${reminderSubject}" (Are you still coming?) with the buttons Ano, přijdu / Nakonec nemůžu (Yes, I'll come / I can't after all), the address and the phone number ${SETKANI.contactPhone}. Meeting at ${d.clock(SETKANI.start)}.`,
                )}
              </p>
              <div className="stats" style={{ marginTop: 18 }}>
                <div className="stat"><div className="stat-num">{reconfirmed}</div><div className="muted">{t('potvrdilo znovu', 'confirmed again')}</div></div>
                <div className="stat"><div className="stat-num">{remindedNoAnswer}</div><div className="muted">{t('připomínka bez odpovědi', 'reminder, no answer')}</div></div>
                <div className="stat"><div className="stat-num">{cancelledAfterReminder}</div><div className="muted">{t('zrušilo po připomínce', 'cancelled after the reminder')}</div></div>
                {tracking && reminded.length > 0 && (
                  <div className="stat"><div className="stat-num">{openedReminder} / {reminded.length}</div><div className="muted">{t('otevřelo připomínku', 'opened the reminder')}</div></div>
                )}
              </div>
              <div className="row-actions" style={{ marginTop: 16 }}>
                <form action={sendReminders}>
                  <input type="hidden" name="mode" value="nove" />
                  <SubmitButton className="btn btn-black btn-small" disabled={toRemind === 0}>
                    {t('Poslat připomínku', 'Send reminder')}{toRemind ? ` (${toRemind})` : ''}
                  </SubmitButton>
                </form>
                <form action={sendReminders}>
                  <input type="hidden" name="mode" value="znovu" />
                  <SubmitButton className="btn btn-ghost btn-small" disabled={remindedNoAnswer === 0}>
                    {t('Znovu všem bez odpovědi', 'Again to everyone without an answer')}{remindedNoAnswer ? ` (${remindedNoAnswer})` : ''}
                  </SubmitButton>
                </form>
                <form action={sendReminderTest}>
                  <SubmitButton className="btn btn-ghost btn-small">{t('Ukázku na', 'Sample to')} {user.email}</SubmitButton>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani/pripominka?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka stránky', 'Sample page')}</a>
              </div>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('4. Dohoda o mlčenlivosti (NDA)', '4. Non-disclosure agreement (NDA)')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  'Kdo potvrdí účast, toho web hned pošle podepsat dohodu: doplní jméno, datum narození a místo, přečte si ji a podepíše se prstem nebo myší. Podepsané PDF hned dostane e-mailem host i adresy ze SETKANI_NOTIFY_EMAILS a tady si ho stáhneš u každého hosta. Kdo nepodepíše online, podepíše vytištěnou dohodu u vstupu.',
                  'Whoever confirms is sent straight on to sign the agreement: they add their name, date of birth and place, read it and sign with a finger or a mouse. The signed PDF goes by e-mail to the guest and to the addresses in SETKANI_NOTIFY_EMAILS, and you can download it here for each guest. Anyone who does not sign online signs a printed copy at the door.',
                )}
              </p>
              {!ndaOn ? (
                <div className="alert alert-info" style={{ marginTop: 16 }}>
                  {t(
                    'Pro podpis dohody je potřeba jednou spustit v Supabase (SQL Editor → New query) tenhle kód. Je i v repu jako supabase/setkani-nda.sql. Do té doby hosté po potvrzení účasti na podpis nepřejdou.',
                    'To sign the agreement, run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/setkani-nda.sql. Until then guests are not sent on to sign after confirming.',
                  )}
                  <pre className="pw-sql">{NDA_SQL}</pre>
                </div>
              ) : (
                <div className="stats" style={{ marginTop: 18 }}>
                  <div className="stat"><div className="stat-num">{ndaSigned} / {coming.length}</div><div className="muted">{t('podepsalo z těch, kdo přijdou', 'signed, of those coming')}</div></div>
                  <div className="stat"><div className="stat-num">{ndaMissing}</div><div className="muted">{t('ještě nepodepsalo', 'not signed yet')}</div></div>
                </div>
              )}
              {!NDA.company.signatory && (
                <p className="small" style={{ margin: '12px 0 0', color: '#b4472a' }}>
                  {t(
                    'V lib/nda/text.ts chybí, kdo podepisuje za JSwin (jméno a funkce). Do té doby je podpis za OPPO v PDF prázdný.',
                    'lib/nda/text.ts does not say who signs for JSwin (name and role). Until it does, the OPPO signature in the PDF is blank.',
                  )}
                </p>
              )}
              <div className="row-actions" style={{ marginTop: 16 }}>
                <form action={sendNdaRequests}>
                  <SubmitButton className="btn btn-black btn-small" disabled={!ndaOn || ndaMissing === 0}>
                    {t('Poslat žádost o podpis', 'Send signing request')}{ndaMissing ? ` (${ndaMissing})` : ''}
                  </SubmitButton>
                </form>
                <form action={sendNdaRequestTest}>
                  <SubmitButton className="btn btn-ghost btn-small">{t('Ukázku na', 'Sample to')} {user.email}</SubmitButton>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani/nda?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka stránky', 'Sample page')}</a>
                {ndaSigned > 0 && (
                  <a className="btn btn-ghost btn-small" href="/admin/setkani/nda?podepsane=1" target="_blank" rel="noopener noreferrer">
                    {t('Stáhnout podepsané', 'Download signed')} ({ndaSigned})
                  </a>
                )}
                <a className="btn btn-ghost btn-small" href="/admin/setkani/nda?tisk=1" target="_blank" rel="noopener noreferrer">
                  {t('Vytisknout nepodepsané', 'Print unsigned')}{ndaMissing ? ` (${ndaMissing})` : ''}
                </a>
                <a className="btn btn-ghost btn-small" href="/admin/setkani/nda?prazdna=1" target="_blank" rel="noopener noreferrer">{t('Prázdná dohoda', 'Blank agreement')}</a>
              </div>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('5. Poděkování, sleva a otázka', '5. Thank-you, discount and question')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  `Po akci. E-mail „${thanksSubject}“ se slevovým kódem ${SETKANI_THANKS.code} a otázkou, jestli by si vzali 256 GB o 5 000 Kč levněji, nebo radši 512 GB. Odpověď je jedno kliknutí v e-mailu a hned se uloží sem. Odejde jen zaškrtnutým, a kdo ho už dostal, tomu znovu nepřijde. Kdo na akci nebyl, má zaškrtnutí předem zrušené.`,
                  `After the event. The e-mail "${thanksSubject}" with the discount code ${SETKANI_THANKS.code} and the question whether they would take 256 GB for 5 000 Kč less or rather 512 GB. Answering is one click in the e-mail and is saved here straight away. It only goes to the ticked guests and never twice to anyone. Guests who did not come are unticked in advance.`,
                )}
              </p>
              {!thanksOn ? (
                <div className="alert alert-info" style={{ marginTop: 16 }}>
                  {t(
                    'Jednou je potřeba v Supabase (SQL Editor → New query) spustit tenhle kód. Je i v repu jako supabase/setkani-podekovani.sql. Pak se tady objeví tlačítko na odeslání.',
                    'Run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/setkani-podekovani.sql. The send button shows up here afterwards.',
                  )}
                  <pre className="pw-sql">{THANKS_SQL}</pre>
                </div>
              ) : (
                <>
                  <div className="stats" style={{ marginTop: 18 }}>
                    <div className="stat"><div className="stat-num">{thanksSent}</div><div className="muted">{t('poděkování odešlo', 'thank-you sent')}</div></div>
                    <div className="stat"><div className="stat-num">{pick256}</div><div className="muted">{t('256 GB, o 5 000 Kč levněji', '256 GB, 5 000 Kč less')}</div></div>
                    <div className="stat"><div className="stat-num">{pick512}</div><div className="muted">{t('radši 512 GB', 'rather 512 GB')}</div></div>
                    <div className="stat"><div className="stat-num">{Math.max(thanksSent - pick256 - pick512, 0)}</div><div className="muted">{t('zatím neodpovědělo', 'no answer yet')}</div></div>
                  </div>
                  <form action={sendThanks} style={{ marginTop: 18 }}>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {coming.map((i) => {
                        const absent = wasAbsent(i);
                        return (
                          <label key={i.id} className="small" style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', opacity: i.thanks_sent_at ? 0.6 : 1 }}>
                            <input type="checkbox" name="id" value={i.id} defaultChecked={!absent && !i.thanks_sent_at} disabled={Boolean(i.thanks_sent_at)} />
                            <strong>{i.name || i.email}</strong>
                            {i.name && <span className="muted">{i.email}</span>}
                            {absent && <span className="att att-no">{t('nebyl(a) na akci', 'did not come')}</span>}
                            {i.thanks_sent_at && <span className="muted">{t('odesláno', 'sent')} {d.stamp(i.thanks_sent_at)}</span>}
                            {i.storage_pick && <span className="att att-yes">{i.storage_pick === '256' ? t('256 GB levněji', '256 GB cheaper') : '512 GB'}</span>}
                          </label>
                        );
                      })}
                    </div>
                    <div className="row-actions" style={{ marginTop: 16 }}>
                      <SubmitButton className="btn btn-black btn-small" disabled={toThank === 0}>
                        {t('Poslat poděkování zaškrtnutým', 'Send thank-you to the ticked')}{toThank ? ` (${toThank})` : ''}
                      </SubmitButton>
                    </div>
                  </form>
                </>
              )}
              <div className="row-actions" style={{ marginTop: 10 }}>
                <form action={sendThanksTest}>
                  <SubmitButton className="btn btn-ghost btn-small">{t('Ukázku na', 'Sample to')} {user.email}</SubmitButton>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani/anketa?t=ukazka&v=256" target="_blank" rel="noopener noreferrer">{t('Ukázka stránky', 'Sample page')}</a>
              </div>
            </div>

            <div className="card" style={{ overflowX: 'auto' }}>
              <h2 style={{ fontSize: 22, marginBottom: 12 }}>{t('Seznam hostů', 'Guest list')} ({all.length})</h2>
              {all.length === 0 ? (
                <p className="muted small">{t('Zatím tu nikdo není. Přidej hosty v kroku 1.', 'Nobody here yet. Add guests in step 1.')}</p>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t('Host', 'Guest')}</th>
                      <th>{t('Pozvánka', 'Invitation')}</th>
                      <th>{t('Odpověď', 'Answer')}</th>
                      <th>{t('Připomínka', 'Reminder')}</th>
                      <th>{t('Odpověď', 'Answer')}</th>
                      <th>{t('Teď platí', 'Current')}</th>
                      {ndaOn && <th>NDA</th>}
                      <th>{t('Akce', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {all.map((i) => (
                      <Row key={i.id} i={i} t={t} d={d} tracking={tracking} nda={ndas.get(i.id)} ndaOn={ndaOn} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
