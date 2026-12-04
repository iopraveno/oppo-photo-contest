import 'server-only';
import { CONTEST, PHOTOWALK, SETKANI } from './config';
import { getPhase } from './contest';
import { SURVEY_VERSIONS, adminHref } from './survey-data';
import { isAdminEmail, isPhotowalkAdminEmail, isSurveyAdminEmail } from './auth';
import { adminDates, translator, type Lang } from './admin-lang';
import { surveyName } from './survey-en';

// Everything we have run (or are running) from this site, in one place: the admin menu and the overview read from here.

export type Tone = 'live' | 'soon' | 'done';
export type ActivityKey = 'setkani' | 'dotazniky' | 'photowalk' | 'soutez';

export type NavLink = {
  href: string;
  label: string;
  /** Path the link is active on; `verze` also has to match for survey versions. */
  path: string;
  verze?: string;
  external?: boolean;
};

export type Activity = {
  key: ActivityKey;
  title: string;
  /** Short date for the menu, e.g. "20. 12." or "20 Dec" */
  when: string;
  status: { label: string; tone: Tone };
  links: NavLink[];
};

export function activities(now = new Date(), lang: Lang = 'cs'): Activity[] {
  const t = translator(lang);
  const { dm } = adminDates(lang);
  const phase = getPhase(now);
  const soon = { label: t('Připravuje se', 'Coming up'), tone: 'soon' } as const;
  const live = { label: t('Probíhá', 'Running'), tone: 'live' } as const;
  const byDates = (start: string, end: string): Activity['status'] =>
    now < new Date(start) ? soon : now < new Date(end) ? live : { label: t('Proběhlo', 'Done'), tone: 'done' };
  return [
    {
      key: 'setkani',
      title: t('Ukázka novinek', 'Product preview'),
      when: dm(SETKANI.start),
      status: byDates(SETKANI.start, SETKANI.end),
      links: [
        { href: '/admin/setkani', label: t('Hosté a odpovědi', 'Guests and answers'), path: '/admin/setkani' },
        { href: '/setkani?t=ukazka', label: t('Ukázka stránky', 'Sample page'), path: '/setkani', external: true },
      ],
    },
    {
      key: 'dotazniky',
      title: t('Dotazníky a ankety', 'Surveys and polls'),
      when: t('průběžně', 'ongoing'),
      status: { label: t('Sbírá odpovědi', 'Collecting answers'), tone: 'live' },
      links: SURVEY_VERSIONS.map((v) => ({ href: adminHref(v.key), label: surveyName(v.def, lang), path: '/admin/dotaznik', verze: v.key })),
    },
    {
      key: 'photowalk',
      title: 'Photo walk',
      when: dm(PHOTOWALK.start),
      status:
        now < new Date(PHOTOWALK.signupEnd)
          ? { label: t('Přihlášky otevřené', 'Sign-ups open'), tone: 'live' }
          : byDates(PHOTOWALK.start, PHOTOWALK.end),
      links: [{ href: '/admin/photowalk', label: t('Přihlášky a účast', 'Sign-ups and attendance'), path: '/admin/photowalk' }],
    },
    {
      key: 'soutez',
      title: t('Lovci světla', 'Photo contest'),
      when: `${dm(CONTEST.start)}-${dm(CONTEST.votingEnd)}`,
      status:
        phase === 'ended' ? { label: t('Skončilo', 'Ended'), tone: 'done' } : phase === 'before' ? soon : live,
      links: [
        { href: '/admin/soutez', label: t('Fotky', 'Photos'), path: '/admin/soutez' },
        { href: '/admin/hlasy', label: t('Kontrola hlasů', 'Vote check'), path: '/admin/hlasy' },
      ],
    },
  ];
}

/** Which activities this person may open. */
export function allowedKeys(email: string | null | undefined): Set<ActivityKey> {
  const keys = new Set<ActivityKey>();
  if (isAdminEmail(email)) keys.add('soutez');
  if (isPhotowalkAdminEmail(email)) {
    keys.add('photowalk');
    keys.add('setkani');
  }
  if (isSurveyAdminEmail(email)) keys.add('dotazniky');
  return keys;
}

export const visibleActivities = (email: string | null | undefined, lang: Lang = 'cs', now = new Date()) => {
  const allowed = allowedKeys(email);
  return activities(now, lang).filter((a) => allowed.has(a.key));
};
