import type { Metadata } from 'next';
import { SETKANI_THANKS } from '@/lib/config';
import { findInviteByToken, isStoragePick, SAMPLE_TOKEN } from '@/lib/setkani';
import { BadLink, Shell } from '../ui';
import AutoPick from './AutoPick';

export const dynamic = 'force-dynamic';

// Hidden page behind the two buttons in the thank-you e-mail; kept out of search.
export const metadata: Metadata = {
  title: 'Díky za odpověď',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

type Search = Promise<{ t?: string; v?: string }>;

export default async function PollPage({ searchParams }: { searchParams: Search }) {
  const { t = '', v } = await searchParams;
  const sample = t === SAMPLE_TOKEN;
  const invite = sample ? true : await findInviteByToken(t);
  const pick = isStoragePick(v) ? v : null;

  if (!invite || !pick) {
    return (
      <Shell title="Odkaz nesedí" sample={sample}>
        <BadLink />
      </Shell>
    );
  }

  return (
    <Shell title="Díky za odpověď" sample={sample}>
      <p className="pw-rsvp-text">Vaše odpověď nám hodně pomůže.</p>
      <AutoPick token={t} initial={pick} />
      <p className="small muted sk-note">
        Slevový kód <strong>{SETKANI_THANKS.code}</strong> stačí zadat při objednávce na{' '}
        <a href={SETKANI_THANKS.eshopUrl} target="_blank" rel="noopener noreferrer">e-shopu OPPO</a>.
      </p>
    </Shell>
  );
}
