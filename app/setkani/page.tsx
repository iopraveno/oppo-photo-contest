import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SETKANI } from '@/lib/config';
import { answersOpen, atStart, finalAnswer, findInviteByToken, onDay, SAMPLE_TOKEN, type Invite } from '@/lib/setkani';
import { answerInvite } from './actions';
import { nb, Answer, BadLink, CalendarButtons, Closed, Facts, NO_PHOTOS, Program, sampleInvite, SaveError, Shell } from './ui';

export const dynamic = 'force-dynamic';

// Hidden page: reachable only through the personal link in the invitation, not linked from the site and kept out of search.
export const metadata: Metadata = {
  title: 'Pozvánka na uzavřenou ukázku novinek OPPO',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

type Search = Promise<{ t?: string; v?: string; chyba?: string; ukazka?: string }>;

const KICKER = 'Uzavřená ukázka novinek OPPO';

export default async function InvitePage({ searchParams }: { searchParams: Search }) {
  const { t = '', v, chyba, ukazka } = await searchParams;
  const sample = t === SAMPLE_TOKEN;
  const invite: Invite | null = sample ? sampleInvite(ukazka) : await findInviteByToken(t);
  const answer = invite ? finalAnswer(invite) : null;

  let title: string;
  let body: ReactNode;

  if (!invite) {
    title = 'Odkaz nesedí';
    body = <BadLink />;
  } else if (!answersOpen()) {
    title = 'Ukázka už začala';
    body = <Closed />;
  } else if (answer === 'yes') {
    title = 'Počítáme s vámi';
    body = (
      <>
        <p className="pw-rsvp-text">
          Díky. Uvidíme se {onDay()} {atStart()} ve {SETKANI.place}.{invite.reminder_sent_at ? '' : ' Pár dní předem vám ještě pošleme krátkou připomínku.'}
        </p>
        <Facts invite={invite} phone />
        <CalendarButtons />
        {SETKANI.noPhotos && <p className="small muted sk-note">{NO_PHOTOS}</p>}
        <div className="pw-rsvp-change">
          <p className="small muted">Plány se změnily?</p>
          <Answer action={answerInvite} token={t} answer="no" label="Nakonec nemůžu" primary={false} />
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
          <Answer action={answerInvite} token={t} answer="yes" label="Přece jen přijdu" primary={false} />
        </div>
      </>
    );
  } else {
    const wantsNo = v === 'ne';
    title = wantsNo ? 'Opravdu nemůžete?' : nb(`Přijdete ${onDay()}?`);
    body = (
      <>
        <p className="pw-rsvp-text">
          {wantsNo
            ? 'Škoda. Jedním klepnutím nám dáte vědět a nebudeme s vámi počítat.'
            : 'Ukážeme vám dvě novinky, které zatím nejsou na trhu a mimo OPPO je skoro nikdo neviděl. Budete je mít v ruce a nás bude zajímat, co na ně říkáte a komu byste je doporučili.'}
        </p>
        <Facts invite={invite} />
        <div className="pw-rsvp-actions">
          {wantsNo ? (
            <>
              <Answer action={answerInvite} token={t} answer="no" label="Nemůžu" primary />
              <Answer action={answerInvite} token={t} answer="yes" label="Ale ne, přijdu" primary={false} />
            </>
          ) : (
            <>
              <Answer action={answerInvite} token={t} answer="yes" label="Ano, přijdu" primary />
              <Answer action={answerInvite} token={t} answer="no" label="Nemůžu" primary={false} />
            </>
          )}
        </div>
        {!wantsNo && <Program />}
        {!wantsNo && (
          <p className="small muted sk-note">
            Pozvánka je osobní, prosíme, nepřeposílejte ji.{SETKANI.noPhotos ? ` ${NO_PHOTOS}` : ''}
          </p>
        )}
      </>
    );
  }

  return (
    <Shell kicker={KICKER} title={title} sample={sample}>
      {chyba === 'ulozeni' && <SaveError />}
      {body}
    </Shell>
  );
}
