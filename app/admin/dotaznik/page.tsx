import type { Metadata } from 'next';
import { requireSurveyAdmin } from '@/lib/auth';
import { SITE_URL } from '@/lib/config';
import { listResponses, surveyByVersion, type SurveyFilters } from '@/lib/survey-data';
import { adminLang } from '@/lib/admin-lang-server';
import { localizeDef } from '@/lib/survey-en';
import Dashboard from './Dashboard';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await adminLang();
  return { title: t('Dotazník: odpovědi', 'Survey: answers'), robots: { index: false, follow: false } };
}

type Search = Promise<Record<string, string | undefined>>;

export default async function SurveyAdmin({ searchParams }: { searchParams: Search }) {
  await requireSurveyAdmin();
  const params = await searchParams;
  const { lang } = await adminLang();
  // English labels in the admin only; stored values and the public survey stay Czech.
  const def = localizeDef(surveyByVersion(params.verze), lang);
  // Only filters this survey offers; anything else in the URL is ignored.
  const allowed = ['src', 'device', ...(def.meeting ? ['meet'] : []), ...def.filters];
  const filters: SurveyFilters = Object.fromEntries(allowed.map((k) => [k, params[k] || undefined]));
  const all = await listResponses(def.slug);
  return (
    <section className="section">
      <div className="container">
        <Dashboard def={def} all={all} filters={filters} siteUrl={SITE_URL} lang={lang} />
      </div>
    </section>
  );
}
