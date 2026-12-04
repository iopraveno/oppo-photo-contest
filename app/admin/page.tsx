import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAnyAdmin } from '@/lib/auth';
import { allowedKeys, activities, type Activity } from '@/lib/admin-activities';
import { CONTEST, PHOTOWALK, SETKANI } from '@/lib/config';
import { getStats } from '@/lib/data';
import { getSeatCounts, listSignups } from '@/lib/photowalk';
import { finalAnswer, listInvites, setkaniReady } from '@/lib/setkani';
import { SURVEY_VERSIONS, adminHref, listResponses } from '@/lib/survey-data';
import PageHead from '@/components/admin/PageHead';
import { adminLang } from '@/lib/admin-lang-server';
import type { AdminDates, T } from '@/lib/admin-lang';
import { surveyName } from '@/lib/survey-en';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Administrace: přehled akcí', 'Admin: all activities'), robots: { index: false, follow: false } };
}

type Num = { value: number | string; label: string };
type Ctx = { a: Activity; t: T; d: AdminDates; lang: 'cs' | 'en' };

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

async function SetkaniCard({ a, t, d, lang }: Ctx) {
  const ready = await setkaniReady();
  const all = ready ? await listInvites() : [];
  const coming = all.filter((i) => finalAnswer(i) === 'yes');
  const days = Math.ceil((new Date(SETKANI.start).getTime() - Date.now()) / 86_400_000);
  return (
    <Card
      a={a}
      meta={<span>{d.day(SETKANI.start)}, {d.range(SETKANI.start, SETKANI.end)}</span>}
      nums={[
        { value: all.length, label: t('hostů v seznamu', 'guests on the list') },
        { value: coming.length, label: t('přijde', 'coming') },
        { value: `${coming.filter((i) => i.reconfirm === 'yes').length}/${coming.length}`, label: t('potvrdilo i připomínku', 'confirmed the reminder too') },
      ]}
      note={
        !ready
          ? t('Nejdřív je potřeba v Supabase spustit supabase/setkani.sql.', 'First run supabase/setkani.sql in Supabase.')
          : days > 0
            ? `${lang === 'en' ? `${days} ${days === 1 ? 'day' : 'days'} to go.` : `Do akce zbývá ${days} ${days === 1 ? 'den' : days <= 4 ? 'dny' : 'dní'}.`} ${all.some((i) => !i.invite_sent_at) ? t('Někteří hosté ještě nemají pozvánku.', 'Some guests have not had the invitation yet.') : ''}`
            : undefined
      }
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/setkani">{t('Otevřít', 'Open')}</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=setkani">Export (CSV)</a>
        </>
      }
    />
  );
}

async function SurveysCard({ a, t, lang }: Ctx) {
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
      meta={<span>{SURVEY_VERSIONS.length} {t('verze', 'versions')}</span>}
      nums={[
        { value: total, label: t('odpovědí celkem', 'answers in total') },
        { value: meet, label: t('chce na setkání', 'want to meet') },
        { value: counts.filter((c) => c.total > 0).length, label: t('verzí s odpověďmi', 'versions with answers') },
      ]}
      note={counts.map((c) => `${surveyName(c.v.def, lang)}: ${c.missing ? t('tabulka chybí', 'table missing') : c.total}`).join(' | ')}
      actions={counts.map((c) => (
        <Link key={c.v.key} className={`btn btn-small ${c.v.key === '' ? 'btn-black' : 'btn-ghost'}`} href={adminHref(c.v.key)}>{surveyName(c.v.def, lang)}</Link>
      ))}
    />
  );
}

async function PhotowalkCard({ a, t, d }: Ctx) {
  const [seats, signups] = await Promise.all([getSeatCounts(), listSignups()]);
  const came = signups.filter((s) => s.status === 'confirmed' && s.attendance === 'yes').length;
  return (
    <Card
      a={a}
      meta={<span>{d.long(PHOTOWALK.start)}, {PHOTOWALK.place}</span>}
      nums={[
        { value: signups.length, label: t('přihlášek', 'sign-ups') },
        { value: `${seats.confirmed}/${PHOTOWALK.capacity}`, label: t('potvrzených míst', 'confirmed places') },
        { value: came, label: t('potvrdilo účast', 'confirmed attendance') },
      ]}
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/photowalk">{t('Otevřít', 'Open')}</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=photowalk">Export (CSV)</a>
        </>
      }
    />
  );
}

async function ContestCard({ a, t, d }: Ctx) {
  const stats = await getStats();
  return (
    <Card
      a={a}
      meta={<span>{d.long(CONTEST.start)} {t('až', 'to')} {d.long(CONTEST.votingEnd)}</span>}
      nums={[
        { value: stats.photos, label: t('fotek', 'photos') },
        { value: stats.entrants, label: t('autorů', 'entrants') },
        { value: stats.votes, label: t('hlasů', 'votes') },
      ]}
      note={a.status.tone === 'done' ? t(`Vítězové vyhlášeni ${d.long(CONTEST.winnersDate)} na Instagramu.`, `Winners announced on Instagram on ${d.long(CONTEST.winnersDate)}.`) : undefined}
      actions={
        <>
          <Link className="btn btn-black btn-small" href="/admin/soutez">{t('Fotky', 'Photos')}</Link>
          <Link className="btn btn-ghost btn-small" href="/admin/hlasy">{t('Kontrola hlasů', 'Vote check')}</Link>
          <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=fotky">Export (CSV)</a>
        </>
      }
    />
  );
}

const CARDS = { setkani: SetkaniCard, dotazniky: SurveysCard, photowalk: PhotowalkCard, soutez: ContestCard } as const;

export default async function AdminOverview() {
  const user = await requireAnyAdmin();
  const { lang, t, d } = await adminLang();
  const allowed = allowedKeys(user.email);
  const list = activities(new Date(), lang).filter((a) => allowed.has(a.key));
  const order: Record<string, number> = { live: 0, soon: 1, done: 2 };
  const running = list.filter((a) => a.status.tone !== 'done').sort((x, y) => order[x.status.tone] - order[y.status.tone]);
  const finished = list.filter((a) => a.status.tone === 'done');

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead title={t('Přehled akcí', 'All activities')}>
          {t(
            'Všechno, co jsme přes tenhle web rozjeli, na jednom místě. Akci otevřeš v menu nebo tlačítkem na kartě.',
            'Everything we have run through this site, in one place. Open an activity from the menu or with the button on its card.',
          )}
        </PageHead>

        {running.length > 0 && (
          <div style={{ display: 'grid', gap: 14 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>{t('Běží a chystá se', 'Running and coming up')}</h2>
            <div className="adm-cards">
              {running.map((a) => {
                const C = CARDS[a.key];
                return <C key={a.key} a={a} t={t} d={d} lang={lang} />;
              })}
            </div>
          </div>
        )}

        {finished.length > 0 && (
          <div style={{ display: 'grid', gap: 14 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>{t('Proběhlo', 'Done')}</h2>
            <div className="adm-cards">
              {finished.map((a) => {
                const C = CARDS[a.key];
                return <C key={a.key} a={a} t={t} d={d} lang={lang} />;
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
