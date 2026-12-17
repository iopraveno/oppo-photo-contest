import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { finalAnswer, findInviteByToken, SAMPLE_TOKEN, SETKANI_PATH, type Invite } from '@/lib/setkani';
import { getNda, ndaReady } from '@/lib/nda/store';
import { ndaDate } from '@/lib/nda/pdf';
import { BadLink, Facts, phoneHref, sampleInvite, Shell } from '../ui';
import { SETKANI } from '@/lib/config';
import NdaForm from './NdaForm';
import { signNda } from './actions';

// Hidden page: the guest who said yes signs the non-disclosure agreement here (link from the confirmation, the reminder or the admin's request).

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Dohoda o mlčenlivosti: ukázka novinek OPPO',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

type Search = Promise<{ t?: string; chyba?: string; ukazka?: string; jmeno?: string; misto?: string; narozeni?: string }>;

const ERRORS: Record<string, string> = {
  narozeni: 'Datum narození nevypadá správně. Napište ho prosím jako den, měsíc a rok, třeba 28. 4. 1997. Podpis se kvůli bezpečnosti nepamatuje, nakreslete ho prosím znovu.',
  udaje: 'Doplňte prosím jméno, místo podpisu a potvrďte souhlas. Podpis se kvůli bezpečnosti nepamatuje, nakreslete ho prosím znovu.',
  podpis: 'Podpis se nepodařilo přečíst. Nakreslete ho prosím znovu.',
  ulozeni: 'Podpis se nepodařilo uložit. Zkuste to prosím za chvíli znovu, nebo nám zavolejte.',
};

function Steps({ done }: { done: boolean }) {
  return (
    <ol className="sk-steps" aria-label="Postup">
      <li className="is-done">Účast potvrzena</li>
      <li className={done ? 'is-done' : 'is-current'}>Dohoda o mlčenlivosti</li>
    </ol>
  );
}

export default async function NdaPage({ searchParams }: { searchParams: Search }) {
  const { t = '', chyba, ukazka, jmeno, misto, narozeni } = await searchParams;
  const sample = t === SAMPLE_TOKEN;
  const invite: Invite | null = sample ? sampleInvite('yes') : t ? await findInviteByToken(t) : null;

  let title: string;
  let body: ReactNode;

  if (!invite) {
    title = 'Odkaz nesedí';
    body = <BadLink />;
  } else {
    const nda = sample ? null : await getNda(invite.id);
    const signedAt = sample ? (ukazka === 'podepsano' ? new Date().toISOString() : null) : (nda?.signed_at ?? null);
    const pdfHref = `${SETKANI_PATH}/nda/pdf?t=${invite.token}`;

    if (signedAt) {
      title = 'Dohoda je podepsaná';
      body = (
        <>
          <Steps done />
          <p className="pw-rsvp-text">
            Děkujeme. Dohodu jste podepsali {ndaDate(signedAt).replace(/ /g, '\u00a0')} a podepsanou kopii jsme vám poslali e-mailem na {invite.email}. Stáhnout si ji můžete i tady.
          </p>
          <Facts phone />
          <div className="pw-rsvp-actions">
            <a className="btn btn-black" href={pdfHref}>
              Stáhnout dohodu (PDF)
            </a>
            <Link className="btn btn-ghost" href={`${SETKANI_PATH}?t=${invite.token}`}>
              Zpět na pozvánku
            </Link>
          </div>
        </>
      );
    } else if (finalAnswer(invite) !== 'yes') {
      title = 'Nejdřív potvrďte účast';
      body = (
        <>
          <p className="pw-rsvp-text">Dohodu o mlčenlivosti podepisují jen hosté, kteří na ukázku přijdou. Nejdřív nám prosím potvrďte účast.</p>
          <div className="pw-rsvp-actions">
            <Link className="btn btn-black" href={`${SETKANI_PATH}?t=${invite.token}&v=ano`}>
              Potvrdit účast
            </Link>
          </div>
        </>
      );
    } else if (!sample && !(await ndaReady())) {
      title = 'Ještě chvilku';
      body = (
        <p className="pw-rsvp-text">
          Podpis dohody tu za chvíli zprovozníme. Zkuste to prosím později, nebo ji podepíšete na místě u vstupu. Kdybyste cokoli potřebovali, volejte na{' '}
          <a href={phoneHref}>{SETKANI.contactPhone}</a>.
        </p>
      );
    } else {
      title = 'Podepište prosím dohodu o mlčenlivosti';
      body = (
        <>
          <Steps done={false} />
          <p className="pw-rsvp-text">
            Na ukázce uvidíte prototypy, které zatím nejsou veřejné. Proto vás před ní prosíme o podpis krátké dohody o mlčenlivosti. Doplňte jméno a datum narození, přečtěte si ji a
            podepište se prstem nebo myší.
          </p>
          <NdaForm
            action={signNda}
            token={invite.token}
            email={invite.email}
            defaultName={jmeno ?? invite.name ?? ''}
            defaultPlace={misto ?? 'Praha'}
            defaultBirth={narozeni ?? ''}
            error={chyba ? ERRORS[chyba] : undefined}
          />
        </>
      );
    }
  }

  return (
    <Shell title={title} sample={sample}>
      {body}
    </Shell>
  );
}
