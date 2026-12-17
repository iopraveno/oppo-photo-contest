import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SETKANI } from '@/lib/config';
import { answersOpen, atStart, dayLabel, finalAnswer, findInviteByToken, markSeen, onDay, onWeekday, SAMPLE_TOKEN, type Invite } from '@/lib/setkani';
import { answerReminder } from '../actions';
import { nb, Answer, BadLink, CalendarButtons, Closed, Facts, NdaStatus, NO_PHOTOS, sampleInvite, SaveError, Shell } from '../ui';
import { ndaReady, ndaSignedAt } from '@/lib/nda/store';

export const dynamic = 'force-dynamic';

// Hidden page: reachable only through the personal link in the reminder, kept out of search.
export const metadata: Metadata = {
  title: 'Potvrzení účasti na ukázce novinek OPPO',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

type Search = Promise<{ t?: string; v?: string; chyba?: string; ukazka?: string }>;


export default async function ReminderPage({ searchParams }: { searchParams: Search }) {
  const { t = '', v, chyba, ukazka } = await searchParams;
  const sample = t === SAMPLE_TOKEN;
  const invite: Invite | null = sample ? sampleInvite(ukazka) : await findInviteByToken(t);
  const answer = invite ? finalAnswer(invite) : null;
  // Coming guests see whether the non-disclosure agreement is signed (only once the NDA table exists).
  const ndaOn = Boolean(invite && answer === 'yes' && (sample || (await ndaReady())));
  const ndaAt = invite && ndaOn && !sample ? await ndaSignedAt(invite.id) : null;
  // First visit from the reminder, for the admin.
  if (invite && !sample && !invite.reminder_viewed_at) await markSeen(invite.token, 'reminder_viewed_at');
  const weekday = dayLabel().split(' ')[0];

  let title: string;
  let body: ReactNode;

  if (!invite) {
    title = 'Odkaz nesedí';
    body = <BadLink />;
  } else if (!answersOpen()) {
    title = 'Ukázka už začala';
    body = <Closed />;
  } else if (answer === 'yes' && invite.reconfirm) {
    title = nb(`Díky, uvidíme se ${onWeekday()}`);
    body = (
      <>
        <p className="pw-rsvp-text">
          Máte potvrzeno. Sraz {atStart()} ve {SETKANI.place}, {SETKANI.address}. S sebou nic nepotřebujete, všechno bude na místě.
        </p>
        <Facts invite={invite} phone />
        {ndaOn && invite && <NdaStatus token={invite.token} signedAt={ndaAt} />}
        <CalendarButtons />
        {SETKANI.noPhotos && <p className="small muted sk-note">{NO_PHOTOS}</p>}
        <div className="pw-rsvp-change">
          <p className="small muted">Plány se změnily?</p>
          <Answer action={answerReminder} token={t} answer="no" label="Nakonec nemůžu" primary={false} />
        </div>
      </>
    );
  } else if (answer === 'no') {
    title = 'Díky, že dáváte vědět';
    body = (
      <>
        <p className="pw-rsvp-text">Nebudeme s vámi počítat. Snad to vyjde příště.</p>
        <div className="pw-rsvp-change">
          <p className="small muted">Nakonec to stihnete?</p>
          <Answer action={answerReminder} token={t} answer="yes" label="Přece jen přijdu" primary={false} />
        </div>
      </>
    );
  } else {
    const wantsNo = v === 'ne';
    title = wantsNo ? 'Nakonec to nevyjde?' : `Platí ${weekday}?`;
    body = (
      <>
        <p className="pw-rsvp-text">
          {wantsNo
            ? 'Škoda, ale díky, že dáváte vědět. Jedním klepnutím odpověď potvrdíte.'
            : `Už ${onDay()} ${atStart()} vám ukážeme novinky, které zatím skoro nikdo neviděl. Potvrďte prosím ještě jednou, že přijdete, ať víme, s kolika lidmi počítat.`}
        </p>
        <Facts invite={invite} phone />
        <div className="pw-rsvp-actions">
          {wantsNo ? (
            <>
              <Answer action={answerReminder} token={t} answer="no" label="Nakonec nemůžu" primary />
              <Answer action={answerReminder} token={t} answer="yes" label="Ale ne, přijdu" primary={false} />
            </>
          ) : (
            <>
              <Answer action={answerReminder} token={t} answer="yes" label="Ano, přijdu" primary />
              <Answer action={answerReminder} token={t} answer="no" label="Nakonec nemůžu" primary={false} />
            </>
          )}
        </div>
      </>
    );
  }

  return (
    <Shell title={title} sample={sample}>
      {chyba === 'ulozeni' && <SaveError />}
      {body}
    </Shell>
  );
}
