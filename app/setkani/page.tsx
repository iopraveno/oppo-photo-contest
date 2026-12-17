import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SETKANI } from '@/lib/config';
import { answersOpen, atStart, emailFromLink, finalAnswer, findInviteByToken, isEmail, markSeen, onDay, SAMPLE_TOKEN, type Invite } from '@/lib/setkani';
import { answerByEmail, answerInvite, answerOpen } from './actions';
import { nb, Answer, BadLink, CalendarButtons, Closed, Facts, NdaStatus, NO_PHOTOS, sampleInvite, SaveError, Shell } from './ui';
import SubmitButton from '@/components/SubmitButton';
import { ndaReady, ndaSignedAt } from '@/lib/nda/store';

export const dynamic = 'force-dynamic';

// Hidden page: reachable only through the link in the invitation, not linked from the site and kept out of search.
// ?t= is the guest's personal page. ?e= comes from the Brevo invitation ({{ contact.EMAIL }}): one tap answers.
// With neither (a forwarded or trimmed link) the guest fills in name and e-mail.
export const metadata: Metadata = {
  title: 'Pozvánka na uzavřenou ukázku novinek OPPO',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

type Search = Promise<{ t?: string; e?: string; v?: string; chyba?: string; ukazka?: string; jmeno?: string; email?: string }>;

const INTRO =
  'Ukážeme vám dvě novinky, které zatím nejsou na trhu a mimo OPPO je skoro nikdo neviděl. Budete je mít v ruce a nás bude zajímat, co na ně říkáte a komu byste je doporučili.';

/** One-tap answer for the Brevo link: the e-mail rides along in a hidden field, nothing to fill in. */
function ByEmail({ e, answer, label, primary }: { e: string; answer: 'yes' | 'no'; label: string; primary: boolean }) {
  return (
    <form action={answerByEmail}>
      <input type="hidden" name="e" value={e} />
      <input type="hidden" name="answer" value={answer} />
      <SubmitButton className={`btn ${primary ? 'btn-black' : 'btn-ghost'}`}>{label}</SubmitButton>
    </form>
  );
}


export default async function InvitePage({ searchParams }: { searchParams: Search }) {
  const { t = '', e = '', v, chyba, ukazka, jmeno = '', email = '' } = await searchParams;
  const fromLink = isEmail(emailFromLink(e)) ? emailFromLink(e) : '';
  const sample = t === SAMPLE_TOKEN;
  const invite: Invite | null = sample ? sampleInvite(ukazka) : t ? await findInviteByToken(t) : null;
  const answer = invite ? finalAnswer(invite) : null;
  // Coming guests see whether the non-disclosure agreement is signed (only once the NDA table exists).
  const ndaOn = Boolean(invite && answer === 'yes' && (sample || (await ndaReady())));
  const ndaAt = invite && ndaOn && !sample ? await ndaSignedAt(invite.id) : null;
  // First visit from the invitation, for the admin (opening the page saves no answer).
  if (invite && !sample && !invite.invite_viewed_at) await markSeen(invite.token, 'invite_viewed_at');

  let title: string;
  let body: ReactNode;

  if (!t && !answersOpen()) {
    title = 'Ukázka už začala';
    body = <Closed />;
  } else if (!t && fromLink) {
    // Link from the Brevo invitation with the guest's e-mail: just confirm with one tap (opening the link saves nothing).
    const wantsNo = v === 'ne';
    title = wantsNo ? 'Opravdu nemůžete?' : nb(`Přijdete ${onDay()}?`);
    body = (
      <>
        <p className="pw-rsvp-text">{wantsNo ? 'Škoda. Jedním klepnutím nám dáte vědět a nebudeme s vámi počítat.' : INTRO}</p>
        {!wantsNo && <Facts />}
        <div className="pw-rsvp-actions">
          {wantsNo ? (
            <>
              <ByEmail e={fromLink} answer="no" label="Nemůžu" primary />
              <ByEmail e={fromLink} answer="yes" label="Ale ne, přijdu" primary={false} />
            </>
          ) : (
            <>
              <ByEmail e={fromLink} answer="yes" label="Ano, přijdu" primary />
              <ByEmail e={fromLink} answer="no" label="Nemůžu" primary={false} />
            </>
          )}
        </div>
        <p className="small muted sk-note">
          Odpověď uložíme k adrese {fromLink}.{!wantsNo && ` Pozvánka je osobní, prosíme, nepřeposílejte ji.${SETKANI.noPhotos ? ` ${NO_PHOTOS}` : ''}`}
        </p>
      </>
    );
  } else if (!t) {
    // No token and no e-mail in the link (forwarded or trimmed): who are you, and are you coming?
    const wantsNo = v === 'ne';
    title = wantsNo ? 'Opravdu nemůžete?' : nb(`Přijdete ${onDay()}?`);
    body = (
      <>
        <p className="pw-rsvp-text">
          {wantsNo
            ? 'Škoda. Napište nám prosím jméno a e-mail, ať víme, s kým nepočítat.'
            : 'Ukážeme vám dvě novinky, které zatím nejsou na trhu a mimo OPPO je skoro nikdo neviděl. Napište nám jméno a e-mail, na který vám přišla pozvánka.'}
        </p>
        <Facts />
        {chyba === 'udaje' && <p className="alert alert-err">Vyplňte prosím jméno a e-mail, na který vám přišla pozvánka.</p>}
        <form action={answerOpen} className="form sk-form">
          <div className="field">
            <label htmlFor="sk-name">Jméno a příjmení</label>
            <input id="sk-name" name="name" className="input" autoComplete="name" defaultValue={jmeno} required maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="sk-email">E-mail</label>
            <input id="sk-email" name="email" type="email" className="input" autoComplete="email" inputMode="email" defaultValue={email} required maxLength={200} />
          </div>
          {/* Honeypot: hidden from people, bots fill it in. */}
          <div className="pw-hp" aria-hidden="true">
            <label htmlFor="sk-website">Web</label>
            <input id="sk-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <div className="pw-rsvp-actions">
            {wantsNo ? (
              <>
                <SubmitButton name="answer" value="no" className="btn btn-black">Nemůžu</SubmitButton>
                <SubmitButton name="answer" value="yes" className="btn btn-ghost">Ale ne, přijdu</SubmitButton>
              </>
            ) : (
              <>
                <SubmitButton name="answer" value="yes" className="btn btn-black">Ano, přijdu</SubmitButton>
                <SubmitButton name="answer" value="no" className="btn btn-ghost">Nemůžu</SubmitButton>
              </>
            )}
          </div>
        </form>
        <p className="small muted sk-note">
          Jméno a e-mail použijeme jen k organizaci ukázky (
          <a href="/ochrana-osobnich-udaju#setkani" target="_blank" rel="noopener noreferrer">ochrana osobních údajů</a>).
          {!wantsNo && ` Pozvánka je osobní, prosíme, nepřeposílejte ji.${SETKANI.noPhotos ? ` ${NO_PHOTOS}` : ''}`}
        </p>
      </>
    );
  } else if (!invite) {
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
        {ndaOn && invite && <NdaStatus token={invite.token} signedAt={ndaAt} />}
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
        {!wantsNo && (
          <p className="small muted sk-note">
            Pozvánka je osobní, prosíme, nepřeposílejte ji.{SETKANI.noPhotos ? ` ${NO_PHOTOS}` : ''}
          </p>
        )}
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
