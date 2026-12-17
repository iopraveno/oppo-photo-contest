import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStats, type Entry } from '@/lib/data';
import { CONTEST } from '@/lib/config';
import PageHead from '@/components/admin/PageHead';
import { adminLang } from '@/lib/admin-lang-server';
import { addEntry, deleteEntry, setHidden } from '../actions';
import SubmitButton from '@/components/SubmitButton';
import Flash from '@/components/admin/Flash';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Lovci světla: fotky', 'Photo contest: photos'), robots: { index: false, follow: false } };
}

type Search = Promise<{ ok?: string; err?: string; n?: string }>;

export default async function ContestAdmin({ searchParams }: { searchParams: Search }) {
  await requireAdmin('/admin/soutez');
  const { ok, err, n } = await searchParams;
  const { t, d } = await adminLang();
  const supabase = createAdminClient();
  const [{ data }, stats] = await Promise.all([
    supabase.from('entry_scores').select('*').order('created_at', { ascending: false }),
    getStats(),
  ]);
  const entries = (data ?? []) as Entry[];
  const perAuthor = new Map<string, number>();
  entries.forEach((e) => perAuthor.set(e.author_handle, (perAuthor.get(e.author_handle) ?? 0) + 1));

  return (
    <section className="section">
      <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <PageHead
          title={t('Lovci světla: fotky', 'Photo contest: photos')}
          activity="soutez"
          meta={<span>{d.long(CONTEST.start)} {t('až', 'to')} {d.long(CONTEST.votingEnd)}</span>}
          links={
            <>
              <Link className="btn btn-ghost btn-small" href="/admin/hlasy">{t('Kontrola hlasů', 'Vote check')}</Link>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=fotky">{t('Export fotek (CSV)', 'Export photos (CSV)')}</a>
              <a className="btn btn-ghost btn-small" href="/api/admin/export?typ=hlasy">{t('Export hlasů (CSV)', 'Export votes (CSV)')}</a>
            </>
          }
        >
          {t(
            `Jednou až dvakrát denně projdi na Instagramu ${CONTEST.hashtag} a označení @${CONTEST.instagramHandle} a nové příspěvky přidej sem.`,
            `Once or twice a day, check ${CONTEST.hashtag} and tags of @${CONTEST.instagramHandle} on Instagram and add new posts here.`,
          )}
        </PageHead>

        <Flash key={n} ok={ok} err={err} closeLabel={t('Zavřít', 'Close')} />

        <div className="stats">
          <div className="stat"><div className="stat-num">{stats.entrants}</div><div className="muted">{t('soutěžících (milník)', 'entrants (milestone)')}</div></div>
          <div className="stat"><div className="stat-num">{stats.photos}</div><div className="muted">{t('fotek v galerii', 'photos in the gallery')}</div></div>
          <div className="stat"><div className="stat-num">{stats.votes}</div><div className="muted">{t('hlasů', 'votes')}</div></div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 24, marginBottom: 16 }}>{t('Přidat příspěvek', 'Add a post')}</h2>
          <form action={addEntry} className="form" style={{ maxWidth: 560 }}>
            <div className="field">
              <label htmlFor="url">{t('Odkaz na příspěvek', 'Link to the post')}</label>
              <input id="url" name="url" className="input" placeholder="https://www.instagram.com/p/…" required />
            </div>
            <div className="field">
              <label htmlFor="handle">{t('Instagram autora (bez @)', "Author's Instagram (without @)")}</label>
              <input id="handle" name="handle" className="input" placeholder="jana.foti" required />
            </div>
            <label className="checkbox"><input type="checkbox" name="oppo" /> {t(`V popisku je ${CONTEST.oppoHashtag}`, `The caption has ${CONTEST.oppoHashtag}`)}</label>
            <label className="checkbox">
              <input type="checkbox" name="force" />{' '}
              {t(
                `Přidat i přes limit (víc než 1 fotka týdně nebo víc než ${CONTEST.maxEntriesPerPerson})`,
                `Add despite the limit (more than 1 photo a week or more than ${CONTEST.maxEntriesPerPerson})`,
              )}
            </label>
            <SubmitButton className="btn btn-primary">{t('Schválit a přidat do galerie', 'Approve and add to the gallery')}</SubmitButton>
          </form>
          <p className="small muted" style={{ marginTop: 12 }}>
            {t(
              `Před přidáním zkontroluj: fotka sedí do tématu, účet je veřejný a sleduje nás, příspěvek je jedna fotka a v popisku je ${CONTEST.hashtag}.`,
              `Before adding, check that the photo fits the theme, the account is public and follows us, the post is a single photo and the caption has ${CONTEST.hashtag}.`,
            )}
          </p>
        </div>

        <div className="card" style={{ overflowX: 'auto' }}>
          <h2 style={{ fontSize: 24, marginBottom: 16 }}>{t('Fotky', 'Photos')} ({entries.length})</h2>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t('Autor', 'Author')}</th>
                <th>{t('Příspěvek', 'Post')}</th>
                <th>{t('Hlasy', 'Votes')}</th>
                <th>{t('Přidáno', 'Added')}</th>
                <th>{t('Akce', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className={e.hidden ? 'is-hidden' : undefined}>
                  <td>
                    <a href={`https://www.instagram.com/${e.author_handle}/`} target="_blank" rel="noopener noreferrer">@{e.author_handle}</a>
                    {e.shot_on_oppo && <span className="badge">OPPO</span>}
                    {(perAuthor.get(e.author_handle) ?? 0) > CONTEST.maxEntriesPerPerson && <span className="badge">{t('nad limit', 'over the limit')}</span>}
                    {e.hidden && <span className="badge">{t('skryto', 'hidden')}</span>}
                  </td>
                  <td><a href={e.permalink} target="_blank" rel="noopener noreferrer">{e.shortcode}</a></td>
                  <td><Link href={`/admin/hlasy?fotka=${e.id}`}>{e.votes}</Link></td>
                  <td>{d.stamp(e.created_at)}</td>
                  <td>
                    <div className="row-actions">
                      <form action={setHidden}>
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="hidden" value={e.hidden ? 'false' : 'true'} />
                        <SubmitButton className="btn btn-ghost btn-small">{e.hidden ? t('Zobrazit', 'Show') : t('Skrýt', 'Hide')}</SubmitButton>
                      </form>
                      <form action={deleteEntry} className="row-actions">
                        <input type="hidden" name="id" value={e.id} />
                        <input name="confirm" className="input" placeholder={t('ano', 'yes')} style={{ width: 64, minHeight: 38 }} aria-label={t('Potvrzení smazání', 'Confirm delete')} />
                        <SubmitButton className="btn btn-dark btn-small">{t('Smazat', 'Delete')}</SubmitButton>
                      </form>
                    </div>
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
