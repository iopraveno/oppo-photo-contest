import 'server-only';
import { CONTEST, PHOTOWALK, SETKANI } from './config';
import { getPhase } from './contest';
import { SURVEY_VERSIONS, adminHref } from './survey-data';
import { isAdminEmail, isPhotowalkAdminEmail, isSurveyAdminEmail } from './auth';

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
  /** Short date for the menu, e.g. "20. 12." */
  when: string;
  status: { label: string; tone: Tone };
  links: NavLink[];
};

const prague = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', ...opts });
const dm = (iso: string) => prague({ day: 'numeric', month: 'numeric' }).format(new Date(iso)).replace(/\s/g, ' ');

function byDates(start: string, end: string, now: Date, before = 'Připravuje se'): Activity['status'] {
  if (now < new Date(start)) return { label: before, tone: 'soon' };
  if (now < new Date(end)) return { label: 'Probíhá', tone: 'live' };
  return { label: 'Proběhlo', tone: 'done' };
}

export function activities(now = new Date()): Activity[] {
  const phase = getPhase(now);
  return [
    {
      key: 'setkani',
      title: 'Ukázka novinek',
      when: dm(SETKANI.start),
      status: byDates(SETKANI.start, SETKANI.end, now),
      links: [
        { href: '/admin/setkani', label: 'Hosté a odpovědi', path: '/admin/setkani' },
        { href: '/setkani?t=ukazka', label: 'Ukázka stránky', path: '/setkani', external: true },
      ],
    },
    {
      key: 'dotazniky',
      title: 'Dotazníky a ankety',
      when: 'průběžně',
      status: { label: 'Sbírá odpovědi', tone: 'live' },
      links: SURVEY_VERSIONS.map((v) => ({ href: adminHref(v.key), label: v.def.name, path: '/admin/dotaznik', verze: v.key })),
    },
    {
      key: 'photowalk',
      title: 'Photo walk',
      when: dm(PHOTOWALK.start),
      status:
        now < new Date(PHOTOWALK.signupEnd)
          ? { label: 'Přihlášky otevřené', tone: 'live' }
          : byDates(PHOTOWALK.start, PHOTOWALK.end, now),
      links: [{ href: '/admin/photowalk', label: 'Přihlášky a účast', path: '/admin/photowalk' }],
    },
    {
      key: 'soutez',
      title: 'Lovci světla',
      when: `${dm(CONTEST.start)}-${dm(CONTEST.votingEnd)}`,
      status:
        phase === 'ended' ? { label: 'Skončilo', tone: 'done' } : phase === 'before' ? { label: 'Připravuje se', tone: 'soon' } : { label: 'Probíhá', tone: 'live' },
      links: [
        { href: '/admin/soutez', label: 'Fotky', path: '/admin/soutez' },
        { href: '/admin/hlasy', label: 'Kontrola hlasů', path: '/admin/hlasy' },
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

export const visibleActivities = (email: string | null | undefined, now = new Date()) => {
  const allowed = allowedKeys(email);
  return activities(now).filter((a) => allowed.has(a.key));
};
