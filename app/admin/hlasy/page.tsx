import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import PageHead from '@/components/admin/PageHead';
import { adminLang } from '@/lib/admin-lang-server';
import { deleteVote, deleteVotesByIp } from '../actions';
import SubmitButton from '@/components/SubmitButton';
import Flash from '@/components/admin/Flash';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Kontrola hlasů', 'Vote check'), robots: { index: false, follow: false } };
}

type Search = Promise<{ fotka?: string; ok?: string; err?: string; n?: string }>;
type Vote = { id: number; entry_id: string; voter_email: string | null; ip_hash: string | null; created_at: string; entries: { author_handle: string } | null };

export default async function VotesPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin('/admin/hlasy');
  const { fotka, ok, err, n } = await searchParams;
  const { t, d } = await adminLang();
  const supabase = createAdminClient();

  let query = supabase
    .from('votes')
    .select('id, entry_id, voter_email, ip_hash, created_at, entries(author_handle)')
    .order('created_at', { ascending: false })
    .limit(300);
  if (fotka && /^[0-9a-f-]{36}$/i.test(fotka)) query = query.eq('entry_id', fotka);
  const { data } = await query;
  const votes = (data ?? []) as unknown as Vote[];

  // Suspicious patterns in the last 24 hours: many votes from one IP, many votes per photo per hour.
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recent } = await supabase.from('votes').select('entry_id, ip_hash, created_at').gte('created_at', dayAgo).limit(20000);
  const byIp = new Map<string, number>();
  const byEntryHour = new Map<string, number>();
  (recent ?? []).forEach((v) => {
    if (v.ip_hash) byIp.set(v.ip_hash, (byIp.get(v.ip_hash) ?? 0) + 1);
    const key = `${v.entry_id}|${String(v.created_at).slice(0, 13)}`;
    byEntryHour.set(key, (byEntryHour.get(key) ?? 0) + 1);
  });
  const topIps = [...byIp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const spikes = [...byEntryHour.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <PageHead
          title={t('Lovci světla: kontrola hlasů', 'Photo contest: vote check')}
          activity="soutez"
          links={
            <>
              <Link className="btn btn-ghost btn-small" href="/admin/soutez">{t('Fotky', 'Photos')}</Link>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=hlasy">{t('Export hlasů (CSV)', 'Export votes (CSV)')}</a>
            </>
          }
        >
          {t(
            'Hledej skoky: hodně hlasů z jedné IP adresy nebo desítky hlasů pro jednu fotku během jedné hodiny. Podezřelé hlasy zruš.',
            'Look for spikes: many votes from one IP address or dozens of votes for one photo within an hour. Cancel suspicious votes.',
          )}
        </PageHead>
        <Flash key={n} ok={ok} err={err} closeLabel={t('Zavřít', 'Close')} />

        <div className="grid-3" style={{ marginTop: 0 }}>
          <div className="card" style={{ overflowX: 'auto' }}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t('Nejvíc hlasů z jedné IP (24 h)', 'Most votes from one IP (24 h)')}</h2>
            <table className="admin-table">
              <tbody>
                {topIps.map(([ip, n]) => (
                  <tr key={ip}>
                    <td><code>{ip.slice(0, 10)}</code></td>
                    <td>{n}</td>
                    <td>
                      <form action={deleteVotesByIp}>
                        <input type="hidden" name="ip" value={ip} />
                        <SubmitButton className="btn btn-ghost btn-small">{t('Zrušit vše', 'Cancel all')}</SubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card" style={{ overflowX: 'auto' }}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>{t('Nejvíc hlasů za hodinu (24 h)', 'Most votes per hour (24 h)')}</h2>
            <table className="admin-table">
              <tbody>
                {spikes.map(([key, n]) => {
                  const [entryId, hour] = key.split('|');
                  return (
                    <tr key={key}>
                      <td><Link href={`/admin/hlasy?fotka=${entryId}`}>{entryId.slice(0, 8)}</Link></td>
                      <td>{hour.replace('T', ' ')}:00 UTC</td>
                      <td>{n}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ overflowX: 'auto' }}>
          <h2 style={{ fontSize: 20, marginBottom: 12 }}>
            {fotka ? t('Hlasy pro vybranou fotku', 'Votes for the selected photo') : t('Posledních 300 hlasů', 'Latest 300 votes')}{' '}
            {fotka && <Link href="/admin/hlasy" className="small">({t('zobrazit vše', 'show all')})</Link>}
          </h2>
          <table className="admin-table">
            <thead>
              <tr><th>{t('Čas', 'Time')}</th><th>{t('Fotka', 'Photo')}</th><th>E-mail</th><th>IP</th><th></th></tr>
            </thead>
            <tbody>
              {votes.map((v) => (
                <tr key={v.id}>
                  <td>{d.stampSec(v.created_at)}</td>
                  <td><Link href={`/admin/hlasy?fotka=${v.entry_id}`}>@{v.entries?.author_handle ?? '?'}</Link></td>
                  <td>{v.voter_email}</td>
                  <td><code>{v.ip_hash?.slice(0, 10)}</code></td>
                  <td>
                    <form action={deleteVote}>
                      <input type="hidden" name="id" value={v.id} />
                      <SubmitButton className="btn btn-ghost btn-small">{t('Zrušit', 'Cancel')}</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
