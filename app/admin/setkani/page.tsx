import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSetkaniAdmin } from '@/lib/auth';
import PageHead from '@/components/admin/PageHead';
import { SETKANI } from '@/lib/config';
import { atStart, dayLabel, finalAnswer, listInvites, setkaniReady, timeLabel, type Answer, type Invite } from '@/lib/setkani';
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
  sendReminderTest,
} from './actions';

export const dynamic = 'force-dynamic';
// Sending to everyone goes one e-mail at a time over SMTP.
export const maxDuration = 60;
export const metadata: Metadata = { title: 'Ukázka novinek: hosté', robots: { index: false, follow: false } };

type Search = Promise<{ ok?: string; err?: string }>;

const timeFmt = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' });
const t = (iso: string | null | undefined) => (iso ? timeFmt.format(new Date(iso)) : '');

const SOURCE: Record<string, string> = { rucne: 'ručně', photowalk: 'photo walk', dotaznik: 'dotazník' };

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

function AnswerBadge({ value, at, empty }: { value: Answer | null; at: string | null; empty: string }) {
  if (!value) return <span className="att att-none">{empty}</span>;
  return (
    <span className="small">
      <span className={`att ${value === 'yes' ? 'att-yes' : 'att-no'}`}>{value === 'yes' ? 'Přijde' : 'Nepřijde'}</span>
      <br />
      <span className="muted">{t(at)}</span>
    </span>
  );
}

function Row({ i }: { i: Invite }) {
  const final = finalAnswer(i);
  return (
    <tr className={final === 'no' ? 'is-hidden' : undefined}>
      <td>
        <strong>{i.name || <span className="muted">bez jména</span>}</strong>
        <div className="small"><a href={`mailto:${i.email}`}>{i.email}</a></div>
        <span className="badge" style={{ marginLeft: 0 }}>{SOURCE[i.source] ?? i.source}</span>
      </td>
      <td className="small" style={{ whiteSpace: 'nowrap' }}>{i.invite_sent_at ? t(i.invite_sent_at) : <strong>neodešla</strong>}</td>
      <td><AnswerBadge value={i.rsvp} at={i.rsvp_at} empty={i.invite_sent_at ? 'Bez odpovědi' : '-'} /></td>
      <td className="small" style={{ whiteSpace: 'nowrap' }}>{i.reminder_sent_at ? t(i.reminder_sent_at) : <span className="muted">-</span>}</td>
      <td><AnswerBadge value={i.reconfirm} at={i.reconfirm_at} empty={i.reminder_sent_at ? 'Bez odpovědi' : '-'} /></td>
      <td>
        {final === 'yes' ? <span className="att att-yes">Přijde</span> : final === 'no' ? <span className="att att-no">Nepřijde</span> : <span className="att att-none">?</span>}
      </td>
      <td>
        <div className="row-actions">
          <form action={sendInvite}>
            <input type="hidden" name="id" value={i.id} />
            <button className="btn btn-ghost btn-small" type="submit">{i.invite_sent_at ? 'Pozvánku znovu' : 'Poslat pozvánku'}</button>
          </form>
          {final === 'yes' && !i.reconfirm && (
            <form action={sendReminder}>
              <input type="hidden" name="id" value={i.id} />
              <button className="btn btn-ghost btn-small" type="submit">{i.reminder_sent_at ? 'Připomenout znovu' : 'Poslat připomínku'}</button>
            </form>
          )}
          {final !== 'yes' && (
            <form action={markAnswer}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="answer" value="yes" />
              <button className="btn btn-ghost btn-small" type="submit" title="Když se ozval(a) telefonem nebo osobně">Označit: přijde</button>
            </form>
          )}
          {final !== 'no' && (
            <form action={markAnswer}>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="answer" value="no" />
              <button className="btn btn-ghost btn-small" type="submit" title="Když se omluvil(a) telefonem nebo osobně">Označit: nepřijde</button>
            </form>
          )}
          <form action={deleteInvite} className="row-actions">
            <input type="hidden" name="id" value={i.id} />
            <input name="confirm" className="input" placeholder="ano" style={{ width: 56, minHeight: 38 }} aria-label="Potvrzení smazání" />
            <button className="btn btn-ghost btn-small" type="submit">Smazat</button>
          </form>
        </div>
      </td>
    </tr>
  );
}

export default async function SetkaniAdmin({ searchParams }: { searchParams: Search }) {
  const user = await requireSetkaniAdmin();
  const mail = mailSetupSummary();
  const { ok, err } = await searchParams;
  const ready = await setkaniReady();
  const all = ready ? await listInvites() : [];

  const notInvited = all.filter((i) => !i.invite_sent_at).length;
  const invited = all.filter((i) => i.invite_sent_at);
  const coming = all.filter((i) => finalAnswer(i) === 'yes');
  const notComing = all.filter((i) => finalAnswer(i) === 'no').length;
  const noAnswer = invited.filter((i) => !finalAnswer(i)).length;
  const toRemind = coming.filter((i) => !i.reminder_sent_at && !i.reconfirm).length;
  const remindedNoAnswer = coming.filter((i) => i.reminder_sent_at && !i.reconfirm).length;
  const reconfirmed = coming.filter((i) => i.reconfirm === 'yes').length;
  const cancelledAfterReminder = all.filter((i) => i.reconfirm === 'no' && finalAnswer(i) === 'no').length;
  const notifyTeam = Boolean((process.env.SETKANI_NOTIFY_EMAILS || process.env.PHOTOWALK_NOTIFY_EMAILS || '').trim());
  const started = new Date() >= new Date(SETKANI.start);

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead
          title={SETKANI.title}
          activity="setkani"
          meta={<span>{dayLabel()}, {timeLabel()}, {SETKANI.place}, {SETKANI.address}</span>}
          links={
            <>
              <a className="btn btn-ghost btn-small" href="/setkani?t=ukazka" target="_blank" rel="noopener noreferrer">Ukázka pozvánky ↗</a>
              <a className="btn btn-ghost btn-small" href="/setkani/pripominka?t=ukazka" target="_blank" rel="noopener noreferrer">Ukázka připomínky ↗</a>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=setkani">Export hostů (CSV)</a>
            </>
          }
        >
          Hosté dostanou pozvánku s osobním odkazem na skrytou stránku, kde jedním klepnutím odpoví. Pár dní před akcí pošleš
          připomínku těm, kdo řekli ano, a ti potvrdí ještě jednou. Platí vždy poslední odpověď.
        </PageHead>

        {ok && <p className="alert alert-ok">{ok}</p>}
        {err && <p className="alert alert-err">{err}</p>}
        {!isMailConfigured() && (
          <p className="alert alert-err">E-maily se zatím neposílají: na Vercelu chybí SMTP_HOST, SMTP_USER a SMTP_PASS (viz README, sekce Photo walk).</p>
        )}
        {started && <p className="alert alert-info">Akce už začala. Stránky z e-mailů teď hostům odpovědi neukládají.</p>}

        {!ready ? (
          <div className="alert alert-err">
            Jednou je potřeba v Supabase (SQL Editor → New query) spustit tenhle kód. Je i v repu jako supabase/setkani.sql.
            <pre className="pw-sql">{MIGRATION}</pre>
          </div>
        ) : (
          <>
            <div className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
              <p className="small" style={{ margin: 0 }}>
                <strong>E-maily:</strong> {mail.host}:{mail.port} | odesílatel <code>{mail.from}</code> | heslo {mail.passLength ? 'nastavené' : <strong>chybí</strong>}
              </p>
              <p className="small muted" style={{ margin: 0 }}>
                {notifyTeam
                  ? 'Když si někdo odpověď rozmyslí, přijde upozornění na adresy ze SETKANI_NOTIFY_EMAILS (nebo PHOTOWALK_NOTIFY_EMAILS).'
                  : 'Upozornění na změny odpovědí se neposílají (chybí SETKANI_NOTIFY_EMAILS). Sleduj tenhle přehled.'}
              </p>
            </div>

            <div className="card">
              <div className="stats">
                <div className="stat"><div className="stat-num">{all.length}</div><div className="muted">hostů v seznamu</div></div>
                <div className="stat"><div className="stat-num">{invited.length}</div><div className="muted">pozvánka odešla</div></div>
                <div className="stat"><div className="stat-num">{coming.length}</div><div className="muted">přijde</div></div>
                <div className="stat"><div className="stat-num">{notComing}</div><div className="muted">nepřijde</div></div>
                <div className="stat"><div className="stat-num">{noAnswer}</div><div className="muted">bez odpovědi</div></div>
                <div className="stat"><div className="stat-num">{reconfirmed} / {coming.length}</div><div className="muted">potvrdilo i připomínku</div></div>
              </div>
              {coming.length > 0 && (
                <p className="small muted" style={{ marginTop: 16 }}>
                  E-maily těch, kdo přijdou (pro hromadnou zprávu do skryté kopie): <code style={{ userSelect: 'all' }}>{coming.map((i) => i.email).join(', ')}</code>
                </p>
              )}
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>1. Hosté</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                Každého hosta na samostatný řádek. Stačí e-mail, jméno je nepovinné a vidíš ho jen ty. Funguje „Jana Nováková
                &lt;jana@seznam.cz&gt;“, „jana@seznam.cz, Jana Nováková“ i dva sloupce zkopírované z tabulky. Kdo už v seznamu je, ten se přeskočí.
              </p>
              <form action={addGuests} style={{ marginTop: 14, display: 'grid', gap: 10 }}>
                <textarea name="list" rows={6} className="input" placeholder={'Jana Nováková <jana@seznam.cz>\npetr@gmail.com, Petr Svoboda'} style={{ width: '100%', fontFamily: 'inherit' }} />
                <div className="row-actions">
                  <button className="btn btn-black btn-small" type="submit">Přidat do seznamu</button>
                </div>
              </form>
              <div className="row-actions" style={{ marginTop: 14 }}>
                <form action={importGuests}>
                  <input type="hidden" name="from" value="photowalk" />
                  <button className="btn btn-ghost btn-small" type="submit">Přidat účastníky photo walku</button>
                </form>
                <form action={importGuests}>
                  <input type="hidden" name="from" value="dotaznik" />
                  <button className="btn btn-ghost btn-small" type="submit">Přidat zájemce o setkání z dotazníků</button>
                </form>
              </div>
              <p className="small muted" style={{ margin: '8px 0 0' }}>
                Z dotazníků se přidají jen ti, kdo u setkání odpověděli „Ano“ a nechali e-mail se souhlasem.
              </p>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>2. Pozvánka</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                E-mail „Pozvánka: novinky OPPO, které ještě nikdo neviděl“ s tlačítky Ano, přijdu / Nemůžu. Novinky v něm nejsou
                pojmenované, jen že jde o něco, co zatím nikdo neviděl. Každý host dostane svůj odkaz, takže pozvánku nikomu nepřeposílej.
              </p>
              <div className="row-actions" style={{ marginTop: 16 }}>
                <form action={sendInvites}>
                  <input type="hidden" name="mode" value="nove" />
                  <button className="btn btn-black btn-small" type="submit" disabled={notInvited === 0}>
                    Poslat pozvánku{notInvited ? ` (${notInvited})` : ''}
                  </button>
                </form>
                <form action={sendInvites}>
                  <input type="hidden" name="mode" value="znovu" />
                  <button className="btn btn-ghost btn-small" type="submit" disabled={noAnswer === 0}>
                    Znovu všem bez odpovědi{noAnswer ? ` (${noAnswer})` : ''}
                  </button>
                </form>
                <form action={sendInviteTest}>
                  <button className="btn btn-ghost btn-small" type="submit">Ukázku na {user.email}</button>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani?t=ukazka" target="_blank" rel="noopener noreferrer">Ukázka stránky</a>
              </div>
            </div>

            <div className="card">
              <h2 style={{ fontSize: 22, marginBottom: 8 }}>3. Připomínka</h2>
              <p className="small muted" style={{ maxWidth: '62em', margin: 0 }}>
                Pár dní před akcí. Odejde jen těm, kdo řekli, že přijdou: „{dayLabel().replace(/^./, (c) => c.toUpperCase())}: platí, že přijdete?“ s
                tlačítky Ano, přijdu / Nakonec nemůžu, adresou a telefonem {SETKANI.contactPhone}. Sraz {atStart()}.
              </p>
              <div className="stats" style={{ marginTop: 18 }}>
                <div className="stat"><div className="stat-num">{reconfirmed}</div><div className="muted">potvrdilo znovu</div></div>
                <div className="stat"><div className="stat-num">{remindedNoAnswer}</div><div className="muted">připomínka bez odpovědi</div></div>
                <div className="stat"><div className="stat-num">{cancelledAfterReminder}</div><div className="muted">zrušilo po připomínce</div></div>
              </div>
              <div className="row-actions" style={{ marginTop: 16 }}>
                <form action={sendReminders}>
                  <input type="hidden" name="mode" value="nove" />
                  <button className="btn btn-black btn-small" type="submit" disabled={toRemind === 0}>
                    Poslat připomínku{toRemind ? ` (${toRemind})` : ''}
                  </button>
                </form>
                <form action={sendReminders}>
                  <input type="hidden" name="mode" value="znovu" />
                  <button className="btn btn-ghost btn-small" type="submit" disabled={remindedNoAnswer === 0}>
                    Znovu všem bez odpovědi{remindedNoAnswer ? ` (${remindedNoAnswer})` : ''}
                  </button>
                </form>
                <form action={sendReminderTest}>
                  <button className="btn btn-ghost btn-small" type="submit">Ukázku na {user.email}</button>
                </form>
                <a className="btn btn-ghost btn-small" href="/setkani/pripominka?t=ukazka" target="_blank" rel="noopener noreferrer">Ukázka stránky</a>
              </div>
            </div>

            <div className="card" style={{ overflowX: 'auto' }}>
              <h2 style={{ fontSize: 22, marginBottom: 12 }}>Seznam hostů ({all.length})</h2>
              {all.length === 0 ? (
                <p className="muted small">Zatím tu nikdo není. Přidej hosty v kroku 1.</p>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Host</th>
                      <th>Pozvánka</th>
                      <th>Odpověď</th>
                      <th>Připomínka</th>
                      <th>Odpověď</th>
                      <th>Teď platí</th>
                      <th>Akce</th>
                    </tr>
                  </thead>
                  <tbody>{all.map((i) => <Row key={i.id} i={i} />)}</tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
