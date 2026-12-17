import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePhotowalkAdmin } from '@/lib/auth';
import { PHOTOWALK } from '@/lib/config';
import { attendanceReady, listSignups, thanksReady, type Signup } from '@/lib/photowalk';
import PageHead from '@/components/admin/PageHead';
import { adminLang } from '@/lib/admin-lang-server';
import type { AdminDates, T } from '@/lib/admin-lang';
import { isMailConfigured, mailSetupSummary } from '@/lib/mail';
import Seats from '@/components/Seats';
import {
  confirmSignup,
  deleteSignup,
  resendConfirmation,
  sendReminder,
  sendReminders,
  sendReminderTest,
  sendTestEmail,
  sendThanks,
  sendThanksTest,
  setSignupStatus,
} from './actions';
import SubmitButton from '@/components/SubmitButton';
import Flash from '@/components/admin/Flash';

export const dynamic = 'force-dynamic';
// Sending the reminder to everyone goes one e-mail at a time over SMTP.
export const maxDuration = 60;
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Photo walk: přihlášky', 'Photo walk: sign-ups'), robots: { index: false, follow: false } };
}

type Search = Promise<{ ok?: string; err?: string; n?: string }>;

type L = { t: T; d: AdminDates };

const MIGRATION = `alter table public.photowalk_signups
  add column if not exists rsvp_token       uuid not null default gen_random_uuid(),
  add column if not exists attendance       text check (attendance in ('yes', 'no')),
  add column if not exists attendance_at    timestamptz,
  add column if not exists reminder_sent_at timestamptz;
create unique index if not exists photowalk_signups_rsvp_token_idx on public.photowalk_signups (rsvp_token);`;

const MIGRATION_THANKS = `alter table public.photowalk_signups
  add column if not exists thanks_sent_at timestamptz,
  add column if not exists discount_code  text;`;

/** The participant's own answer from /photowalk/potvrzeni. */
function Attendance({ s, t, d }: { s: Signup } & L) {
  if (s.status === 'confirmed' && s.attendance === 'yes') {
    return <span className="small"><span className="att att-yes">{t('Dorazí', 'Coming')}</span><br /><span className="muted">{t('potvrdil(a)', 'confirmed')} {d.stamp(s.attendance_at)}</span></span>;
  }
  if (s.status === 'confirmed') {
    return (
      <span className="small">
        <span className="att att-none">{t('Bez odpovědi', 'No answer')}</span>
        <br />
        <span className="muted">{s.reminder_sent_at ? `${t('připomínka', 'reminder')} ${d.stamp(s.reminder_sent_at)}` : t('připomínka zatím neodešla', 'reminder not sent yet')}</span>
      </span>
    );
  }
  if (s.attendance === 'no') {
    return <span className="small"><span className="att att-no">{t('Uvolnil(a) místo', 'Gave up the place')}</span><br /><span className="muted">{d.stamp(s.attendance_at)}</span></span>;
  }
  return null;
}

function Row({ s, full, attendance, t, d }: { s: Signup; full: boolean; attendance: boolean } & L) {
  return (
    <tr className={s.status === 'declined' ? 'is-hidden' : undefined}>
      <td>
        <strong>{s.name}</strong>
        <div className="small"><a href={`mailto:${s.email}`}>{s.email}</a></div>
      </td>
      <td style={{ whiteSpace: 'nowrap' }}><a href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a></td>
      <td>
        <span className="badge" style={{ marginLeft: 0 }}>{s.brand === PHOTOWALK.otherBrand ? t('jiná', 'other') : s.brand}</span> {s.model}
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>{d.stamp(s.created_at)}</td>
      <td>
        {s.status === 'confirmed' && (
          <span className="small">
            {t('potvrzeno', 'confirmed')} {d.stamp(s.confirmed_at)}
            <br />
            {s.confirm_email_sent_at ? <span className="muted">e-mail {d.stamp(s.confirm_email_sent_at)}</span> : <strong>{t('e-mail neodešel', 'e-mail not sent')}</strong>}
            {s.thanks_sent_at && (
              <>
                <br />
                <span className="muted">{t('poděkování', 'thank-you')} {d.stamp(s.thanks_sent_at)}{s.discount_code ? `, ${t('kód', 'code')} ${s.discount_code}` : ''}</span>
              </>
            )}
          </span>
        )}
        {s.status === 'pending' && <span className="small muted">{t('čeká', 'waiting')}</span>}
        {s.status === 'declined' && <span className="small muted">{s.attendance === 'no' ? t('nedorazí', 'not coming') : t('odmítnuto', 'declined')}</span>}
      </td>
      {attendance && <td><Attendance s={s} t={t} d={d} /></td>}
      <td>
        <div className="row-actions">
          {s.status !== 'confirmed' && (
            <form action={confirmSignup}>
              <input type="hidden" name="id" value={s.id} />
              <SubmitButton className="btn btn-black btn-small" disabled={full} title={full ? t('Kapacita je plná', 'Capacity is full') : undefined}>
                {t('Potvrdit místo', 'Confirm place')}
              </SubmitButton>
            </form>
          )}
          {attendance && s.status === 'confirmed' && s.attendance !== 'yes' && (
            <form action={sendReminder}>
              <input type="hidden" name="id" value={s.id} />
              <SubmitButton className="btn btn-ghost btn-small">{s.reminder_sent_at ? t('Připomenout znovu', 'Remind again') : t('Poslat připomínku', 'Send reminder')}</SubmitButton>
            </form>
          )}
          {s.status === 'confirmed' && (
            <form action={resendConfirmation}>
              <input type="hidden" name="id" value={s.id} />
              <SubmitButton className="btn btn-ghost btn-small">{t('Poslat e-mail znovu', 'Resend e-mail')}</SubmitButton>
            </form>
          )}
          {s.status !== 'pending' && (
            <form action={setSignupStatus}>
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="status" value="pending" />
              <SubmitButton className="btn btn-ghost btn-small">{s.status === 'confirmed' ? t('Uvolnit místo', 'Free the place') : t('Vrátit mezi čekající', 'Back to waiting')}</SubmitButton>
            </form>
          )}
          {s.status === 'pending' && (
            <form action={setSignupStatus}>
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="status" value="declined" />
              <SubmitButton className="btn btn-ghost btn-small">{t('Odmítnout', 'Decline')}</SubmitButton>
            </form>
          )}
          <form action={deleteSignup} className="row-actions">
            <input type="hidden" name="id" value={s.id} />
            <input name="confirm" className="input" placeholder={t('ano', 'yes')} style={{ width: 56, minHeight: 38 }} aria-label={t('Potvrzení smazání', 'Confirm delete')} />
            <SubmitButton className="btn btn-ghost btn-small">{t('Smazat', 'Delete')}</SubmitButton>
          </form>
        </div>
      </td>
    </tr>
  );
}

function Table({ title, rows, full, empty, attendance = false, t, d }: { title: string; rows: Signup[]; full: boolean; empty: string; attendance?: boolean } & L) {
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <h2 style={{ fontSize: 22, marginBottom: 12 }}>{title} ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="muted small">{empty}</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t('Jméno a e-mail', 'Name and e-mail')}</th>
              <th>{t('Telefon', 'Phone')}</th>
              <th>Model</th>
              <th>{t('Přihlášeno', 'Signed up')}</th>
              <th>{t('Stav', 'Status')}</th>
              {attendance && <th>{t('Účast', 'Attendance')}</th>}
              <th>{t('Akce', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>{rows.map((s) => <Row key={s.id} s={s} full={full} attendance={attendance} t={t} d={d} />)}</tbody>
        </table>
      )}
    </div>
  );
}

export default async function PhotoWalkAdmin({ searchParams }: { searchParams: Search }) {
  const user = await requirePhotowalkAdmin();
  const mail = mailSetupSummary();
  const { ok, err, n } = await searchParams;
  const { t, d } = await adminLang();
  const all = await listSignups();
  const confirmed = all.filter((s) => s.status === 'confirmed');
  const pending = all.filter((s) => s.status === 'pending');
  const declined = all.filter((s) => s.status === 'declined');
  const full = confirmed.length >= PHOTOWALK.capacity;
  const free = Math.max(PHOTOWALK.capacity - confirmed.length, 0);
  const ready = await attendanceReady();
  const coming = confirmed.filter((s) => s.attendance === 'yes').length;
  const noAnswer = confirmed.filter((s) => !s.attendance);
  const notReminded = noAnswer.filter((s) => !s.reminder_sent_at).length;
  const gaveUp = declined.filter((s) => s.attendance === 'no').length;
  const notifyTeam = Boolean((process.env.PHOTOWALK_NOTIFY_EMAILS || '').trim());
  const walkStarted = new Date() >= new Date(PHOTOWALK.start);
  const thanks = walkStarted && (await thanksReady());
  const thanked = confirmed.filter((s) => s.thanks_sent_at).length;
  const toThank = confirmed.length - thanked;
  const lastCodes = [...new Set(confirmed.map((s) => s.discount_code).filter(Boolean))];

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead
          title={t('Photo walk s Martinem Rakem', 'Photo walk with Martin Rak')}
          activity="photowalk"
          meta={<span>{d.day(PHOTOWALK.start)}, {d.range(PHOTOWALK.start, PHOTOWALK.end)}, {PHOTOWALK.place}</span>}
          links={
            <>
              <Link className="btn btn-ghost btn-small" href="/photowalk" target="_blank">{t('Veřejná stránka', 'Public page')} ↗</Link>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=photowalk">{t('Export přihlášek (CSV)', 'Export sign-ups (CSV)')}</a>
            </>
          }
        >
          {t(
            'Přihlášky z /photowalk. Po kliknutí na „Potvrdit místo“ se zaplní čtvereček na webu a účastníkovi odejde potvrzovací e-mail s pozvánkou do kalendáře.',
            'Sign-ups from /photowalk. Clicking "Confirm place" fills a square on the website and sends the participant a confirmation e-mail with a calendar invitation.',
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

        <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
          <p className="small" style={{ margin: 0 }}>
            <strong>E-mail:</strong> {mail.host}:{mail.port} | {t('přihlášení', 'login')} <code>{mail.user}</code> | {t('heslo', 'password')}{' '}
            {mail.passLength ? t('nastavené', 'set') : <strong>{t('chybí', 'missing')}</strong>} | {t('odesílatel', 'sender')} <code>{mail.from}</code>
          </p>
          <form action={sendTestEmail}>
            <SubmitButton className="btn btn-ghost btn-small">{t('Poslat testovací e-mail na', 'Send a test e-mail to')} {user.email}</SubmitButton>
          </form>
        </div>

        <div className="card pw-admin-seats">
          <Seats filled={confirmed.length} total={PHOTOWALK.capacity} size="lg" />
          <div className="stats" style={{ marginTop: 20 }}>
            <div className="stat"><div className="stat-num">{confirmed.length} / {PHOTOWALK.capacity}</div><div className="muted">{t('potvrzeno', 'confirmed')}</div></div>
            <div className="stat"><div className="stat-num">{free}</div><div className="muted">{t('volných míst', 'free places')}</div></div>
            <div className="stat"><div className="stat-num">{pending.length}</div><div className="muted">{t('čeká na potvrzení', 'waiting for confirmation')}</div></div>
            <div className="stat"><div className="stat-num">{declined.length}</div><div className="muted">{t('odmítnuto', 'declined')}</div></div>
          </div>
          {confirmed.length > 0 && (
            <p className="small muted" style={{ marginTop: 16 }}>
              {t('E-maily potvrzených (pro hromadnou zprávu do skryté kopie):', 'E-mails of those confirmed (for a group message in Bcc):')}{' '}
              <code style={{ userSelect: 'all' }}>{confirmed.map((s) => s.email).join(', ')}</code>
            </p>
          )}
        </div>

        {walkStarted &&
          (thanks ? (
            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('Poděkování po akci', 'Thank-you after the event')}</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                {t(
                  `Všem potvrzeným odejde e-mail „Díky za sobotu na Vyšehradě“ se slevovým kódem ${PHOTOWALK.thanks.discount} na e-shop OPPO při nákupu od ${PHOTOWALK.thanks.minOrder}. Kdo nakonec nedorazil, toho před odesláním přesuň tlačítkem Uvolnit místo nebo Odmítnout a poděkování nedostane. Každému odejde jen jednou, druhé kliknutí pošle e-mail jen těm, komu ještě nepřišel.`,
                  `Everyone confirmed gets the e-mail "Díky za sobotu na Vyšehradě" (Thanks for Saturday at Vyšehrad) with a ${PHOTOWALK.thanks.discount} discount code for the OPPO online store on orders from ${PHOTOWALK.thanks.minOrder}. Before sending, move anyone who did not come with Free the place or Decline, and they will not get it. Each person gets it only once; a second click only reaches those who have not had it yet.`,
                )}
              </p>
              <div className="stats" style={{ marginTop: 18 }}>
                <div className="stat"><div className="stat-num">{thanked} / {confirmed.length}</div><div className="muted">{t('poděkování odesláno', 'thank-you sent')}</div></div>
              </div>
              <form className="pw-thanks-form">
                <label>
                  {t('Slevový kód', 'Discount code')}
                  <textarea name="codes" rows={lastCodes.length > 1 ? 6 : 2} defaultValue={lastCodes.length > 1 ? lastCodes.join('\n') : lastCodes[0] ?? PHOTOWALK.thanks.code} placeholder={PHOTOWALK.thanks.code} />
                  <span className="small muted">{t('Jeden kód pro všechny, nebo každý kód na samostatný řádek, pokud má mít každý svůj.', 'One code for everyone, or one code per line if each person should get their own.')}</span>
                </label>
                <label>
                  {t('Platí do', 'Valid until')} <span className="muted">({t('nepovinné', 'optional')})</span>
                  <input name="valid" placeholder="31. 12. 2026" />
                </label>
                <div className="row-actions">
                  <SubmitButton className="btn btn-black btn-small" formAction={sendThanks} disabled={toThank === 0}>
                    {t('Poslat poděkování', 'Send thank-you')}{toThank ? ` (${toThank})` : ''}
                  </SubmitButton>
                  <SubmitButton className="btn btn-ghost btn-small" formAction={sendThanksTest}>{t('Ukázku na', 'Sample to')} {user.email}</SubmitButton>
                </div>
              </form>
            </div>
          ) : (
            <div className="alert alert-err">
              {t(
                'Pro poděkování se slevovým kódem je potřeba jednou spustit v Supabase (SQL Editor → New query) tenhle kód. Je i v repu jako supabase/photowalk-podekovani.sql.',
                'For the thank-you with a discount code, run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/photowalk-podekovani.sql.',
              )}
              <pre className="pw-sql">{MIGRATION_THANKS}</pre>
            </div>
          ))}

        {ready ? (
          <div className="card">
            <h2 style={{ fontSize: 22, marginBottom: 8 }}>{t('Připomínka před akcí', 'Reminder before the event')}</h2>
            <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
              {t(
                'Potvrzeným odejde e-mail „Dorazíte v sobotu?“ s osobním odkazem na stránku, kde jedním klepnutím potvrdí účast, nebo místo uvolní. Kdo místo uvolní, přesune se mezi odmítnuté a na webu se vyprázdní jeho čtvereček, takže můžeš potvrdit náhradníka.',
                'Those confirmed get the e-mail "Dorazíte v sobotu?" (Coming on Saturday?) with a personal link to a page where one tap confirms attendance or frees the place. Whoever frees the place moves to declined and their square on the website empties, so you can confirm someone else.',
              )}{' '}
              {notifyTeam
                ? t('Když někdo místo uvolní, přijde upozornění na adresy z PHOTOWALK_NOTIFY_EMAILS.', 'When someone frees a place, a notice goes to the addresses in PHOTOWALK_NOTIFY_EMAILS.')
                : t(
                    'Upozornění na uvolněná místa se neposílají, protože na Vercelu chybí PHOTOWALK_NOTIFY_EMAILS. Sleduj proto tenhle přehled.',
                    'Notices about freed places are not sent because PHOTOWALK_NOTIFY_EMAILS is missing on Vercel. Keep an eye on this page instead.',
                  )}
            </p>
            <div className="stats" style={{ marginTop: 18 }}>
              <div className="stat"><div className="stat-num">{coming} / {confirmed.length}</div><div className="muted">{t('potvrdilo, že dorazí', 'confirmed they are coming')}</div></div>
              <div className="stat"><div className="stat-num">{noAnswer.length}</div><div className="muted">{t('bez odpovědi', 'no answer')}</div></div>
              <div className="stat"><div className="stat-num">{gaveUp}</div><div className="muted">{t('uvolnilo místo', 'gave up the place')}</div></div>
            </div>
            <div className="row-actions" style={{ marginTop: 18 }}>
              <form action={sendReminders}>
                <input type="hidden" name="mode" value="nove" />
                <SubmitButton className="btn btn-black btn-small" disabled={notReminded === 0}>
                  {t('Poslat připomínku', 'Send reminder')}{notReminded ? ` (${notReminded})` : ''}
                </SubmitButton>
              </form>
              <form action={sendReminders}>
                <input type="hidden" name="mode" value="znovu" />
                <SubmitButton className="btn btn-ghost btn-small" disabled={noAnswer.length === 0}>
                  {t('Připomenout znovu všem bez odpovědi', 'Remind everyone without an answer again')}{noAnswer.length ? ` (${noAnswer.length})` : ''}
                </SubmitButton>
              </form>
              <form action={sendReminderTest}>
                <SubmitButton className="btn btn-ghost btn-small">{t('Ukázku připomínky na', 'Sample reminder to')} {user.email}</SubmitButton>
              </form>
              <a className="btn btn-ghost btn-small" href="/photowalk/potvrzeni?t=ukazka" target="_blank" rel="noopener noreferrer">{t('Ukázka stránky', 'Sample page')}</a>
            </div>
          </div>
        ) : (
          <div className="alert alert-err">
            {t(
              'Pro připomínku a potvrzování účasti je potřeba jednou spustit v Supabase (SQL Editor → New query) tenhle kód. Je i v repu jako supabase/photowalk-ucast.sql.',
              'For the reminder and attendance confirmation, run this once in Supabase (SQL Editor → New query). It is also in the repo as supabase/photowalk-ucast.sql.',
            )}
            <pre className="pw-sql">{MIGRATION}</pre>
          </div>
        )}

        <Table title={t('Čekají na potvrzení', 'Waiting for confirmation')} rows={pending} full={full} empty={t('Žádná nová přihláška.', 'No new sign-ups.')} t={t} d={d} />
        <Table title={t('Potvrzení', 'Confirmed')} rows={confirmed} full={full} empty={t('Zatím nikdo nemá potvrzené místo.', 'Nobody has a confirmed place yet.')} attendance={ready} t={t} d={d} />
        {declined.length > 0 && <Table title={t('Odmítnutí', 'Declined')} rows={declined} full={full} empty="" attendance={ready && gaveUp > 0} t={t} d={d} />}
      </div>
    </section>
  );
}
