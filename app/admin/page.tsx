import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAnyAdmin } from '@/lib/auth';
import { allowedKeys, activities, type Activity } from '@/lib/admin-activities';
import { CONTEST, PHOTOWALK, SETKANI } from '@/lib/config';
import { longDate } from '@/lib/contest';
import { getStats } from '@/lib/data';
import { getSeatCounts, listSignups } from '@/lib/photowalk';
import { finalAnswer, listInvites, setkaniReady, dayLabel, timeLabel } from '@/lib/setkani';
import { SURVEY_VERSIONS, adminHref, listResponses } from '@/lib/survey-data';
import PageHead from '@/components/admin/PageHead';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Administrace: přehled akcí', robots: { index: false, follow: false } };

type Num = { value: number | string; label: string };

function Card({ a, meta, nums, note, actions }: { a: Activity; meta: ReactNode; nums: Num[]; note?: ReactNode; actions: ReactNode }) {
  return (
    <article className="adm-card">
      <div>
        <h2>{a.title}</h2>
        <div className="adm-head-meta" style={{ marginTop: 6 }}>
          <span className={`adm-status adm-status-${a.status.tone}`}>{a.status.label}</span>
          {meta}
        </div>
      </div>
      <dl className="adm-card-nums">
        {nums.map((n) => (
          <div key={n.label}><dt>{n.value}</dt><dd>{n.label}</dd></div>
        ))}
      </dl>
      {note && <p className="adm-card-note">{note}</p>}
      <div className="adm-card-actions">{actions}</div>
    </article>
  );
}

async function SetkaniCard({ a }: { a: Activity }) {
  const ready = await setkaniReady();
  const all = ready ? await listInvites() : [];
  const coming = all.filter((i) => finalAnswer(i) === 'yes');
  const days = Math.ceil((new Date(SETKANI.start).getTime() - Date.now()) / 86_400_000);
  return (
    <Card
      a={a}
      meta={<span>{dayLabel()}, {timeLabel()}</span>}
      nums={[
        { value: all.length, label: 'hostů v seznamu' },
        { value: coming.length, label: 'přijde' },
        { value: `${coming.filter((i) => i.reconfirm === 'yes').length}/${coming.length}`, label: 'potvrdilo i připomínku' },
      ]}
      note={
        !ready
          ? 'Nejdřív je potřeba v Supabase spustit supabase/setkani.sql.'
          : days > 0
            ? `Do akce zbývá ${days} ${days === 1 ? 'den' : days <= 4 ? 'dny' : 'dní'}. ${all.some((i) => !i.invite_sent_at) ? 'Někteří hosté ještě nemají pozvánku.' : ''}`
            : undefined
      }
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/setkani">Otevřít</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=setkani">Export (CSV)</a>
        </>
      }
    />
  );
}

async function SurveysCard({ a }: { a: Activity }) {
  const counts = await Promise.all(
    SURVEY_VERSIONS.map(async (v) => {
      const rows = await listResponses(v.def.slug);
      return { v, total: rows?.length ?? 0, meet: rows?.filter((r) => r.wants_meeting === true).length ?? 0, missing: rows === null };
    }),
  );
  const total = counts.reduce((sum, c) => sum + c.total, 0);
  const meet = counts.reduce((sum, c) => sum + c.meet, 0);
  return (
    <Card
      a={a}
      meta={<span>{SURVEY_VERSIONS.length} verze</span>}
      nums={[
        { value: total, label: 'odpovědí celkem' },
        { value: meet, label: 'chce na setkání' },
        { value: counts.filter((c) => c.total > 0).length, label: 'verzí s odpověďmi' },
      ]}
      note={counts.map((c) => `${c.v.def.name}: ${c.missing ? 'tabulka chybí' : c.total}`).join(' | ')}
      actions={counts.map((c) => (
        <Link key={c.v.key} className={`btn btn-small ${c.v.key === '' ? 'btn-black' : 'btn-ghost'}`} href={adminHref(c.v.key)}>{c.v.def.name}</Link>
      ))}
    />
  );
}

async function PhotowalkCard({ a }: { a: Activity }) {
  const [seats, signups] = await Promise.all([getSeatCounts(), listSignups()]);
  const came = signups.filter((s) => s.status === 'confirmed' && s.attendance === 'yes').length;
  return (
    <Card
      a={a}
      meta={<span>{longDate(PHOTOWALK.start)}, {PHOTOWALK.place}</span>}
      nums={[
        { value: signups.length, label: 'přihlášek' },
        { value: `${seats.confirmed}/${PHOTOWALK.capacity}`, label: 'potvrzených míst' },
        { value: came, label: 'potvrdilo účast' },
      ]}
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/photowalk">Otevřít</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=photowalk">Export (CSV)</a>
        </>
      }
    />
  );
}

async function ContestCard({ a }: { a: Activity }) {
  const stats = await getStats();
  return (
    <Card
      a={a}
      meta={<span>{longDate(CONTEST.start)} až {longDate(CONTEST.votingEnd)}</span>}
      nums={[
        { value: stats.photos, label: 'fotek' },
        { value: stats.entrants, label: 'autorů' },
        { value: stats.votes, label: 'hlasů' },
      ]}
      note={a.status.tone === 'done' ? `Vítězové vyhlášeni ${longDate(CONTEST.winnersDate)} na Instagramu.` : undefined}
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/soutez">Fotky</Link>
          <Link className="btn btn-ghost btn-small" href="/admin/hlasy">Kontrola hlasů</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=fotky">Export (CSV)</a>
        </>
      }
    />
  );
}

const CARDS = { setkani: SetkaniCard, dotazniky: SurveysCard, photowalk: PhotowalkCard, soutez: ContestCard } as const;

export default async function AdminOverview() {
  const user = await requireAnyAdmin();
  const allowed = allowedKeys(user.email);
  const list = activities().filter((a) => allowed.has(a.key));
  const order: Record<string, number> = { live: 0, soon: 1, done: 2 };
  const running = list.filter((a) => a.status.tone !== 'done').sort((x, y) => order[x.status.tone] - order[y.status.tone]);
  const finished = list.filter((a) => a.status.tone === 'done');

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead title="Přehled akcí">Všechno, co jsme přes tenhle web rozjeli, na jednom místě. Akci otevřeš v menu nebo tlačítkem na kartě.</PageHead>

        {running.length > 0 && (
          <div style={{ display: 'grid', gap: 14 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>Běží a chystá se</h2>
            <div className="adm-cards">
              {running.map((a) => {
                const C = CARDS[a.key];
                return <C key={a.key} a={a} />;
              })}
            </div>
          </div>
        )}

        {finished.length > 0 && (
          <div style={{ display: 'grid', gap: 14 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>Proběhlo</h2>
            <div className="adm-cards">
              {finished.map((a) => {
                const C = CARDS[a.key];
                return <C key={a.key} a={a} />;
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
