import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/Logo';
import { SETKANI } from '@/lib/config';
import { dayLabel, googleCalendarUrl, SAMPLE_TOKEN, SETKANI_PATH, timeLabel, type Invite } from '@/lib/setkani';
import SubmitButton from '@/components/SubmitButton';
import Link from 'next/link';

// Shared pieces of the two hidden pages. No contest header or footer: the pages are for invited guests only.

export const phoneHref = `tel:${SETKANI.contactPhone.replace(/\s/g, '')}`;
export const smsHref = `sms:${SETKANI.contactPhone.replace(/\s/g, '')}`;

/** Czech typography for headings: no line break after a one-letter preposition or inside "20. prosince". */
export const nb = (text: string) => text.replace(/(^|\s)([kKsSvVzZoOuUaAiI]) /g, '$1$2\u00a0').replace(/(\d+\.) /g, '$1\u00a0');

export const NO_PHOTOS = 'Novinky jsou zatím vývojové vzorky, proto je prosím nefoťte ani nenatáčejte.';

/** Read-only guest for the admin's test e-mails (?t=ukazka). */
export function sampleInvite(state?: string): Invite {
  const now = new Date().toISOString();
  const base: Invite = {
    id: SAMPLE_TOKEN,
    event: SETKANI.slug,
    name: 'Jana Ukázková',
    email: 'ukazka@example.com',
    source: 'rucne',
    token: SAMPLE_TOKEN,
    invite_sent_at: now,
    rsvp: null,
    rsvp_at: null,
    reminder_sent_at: null,
    reconfirm: null,
    reconfirm_at: null,
    created_at: now,
  };
  if (state === 'yes') return { ...base, rsvp: 'yes', rsvp_at: now, reconfirm: 'yes', reconfirm_at: now };
  if (state === 'no') return { ...base, rsvp: 'no', rsvp_at: now, reconfirm: 'no', reconfirm_at: now };
  return base;
}

export function Shell({ title, sample, children }: { title: string; sample: boolean; children: ReactNode }) {
  return (
    <main className="sk">
      <div className="container sk-top">
        <BrandLogo brand="oppo" height={20} />
      </div>
      <div className="container sk-inner">
        <div className="pw-form-card sk-card">
          {sample && <p className="alert alert-info">Tohle je ukázka stránky z e-mailu. Odpovědi se tady neukládají.</p>}
          <h1 className="pw-rsvp-title">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}

export function Answer({ action, token, answer, label, primary }: { action: (formData: FormData) => Promise<void>; token: string; answer: 'yes' | 'no'; label: string; primary: boolean }) {
  return (
    <form action={action}>
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="answer" value={answer} />
      <SubmitButton className={`btn ${primary ? 'btn-black' : 'btn-ghost'}`}>{label}</SubmitButton>
    </form>
  );
}

export function Facts({ invite, phone = false }: { invite?: Invite; phone?: boolean }) {
  return (
    <dl className="pw-rsvp-facts">
      <div><dt>Kdy</dt><dd>{dayLabel()}, {timeLabel()}</dd></div>
      <div>
        <dt>Kde</dt>
        <dd>
          {SETKANI.place}, {SETKANI.address}, <a href={SETKANI.mapsUrl} target="_blank" rel="noopener noreferrer">{SETKANI.transport}</a>
        </dd>
      </div>
      {invite && <div><dt>Pozvánka</dt><dd>{invite.name || invite.email}</dd></div>}
      {phone && (
        <div>
          <dt>Telefon</dt>
          <dd>
            <a href={phoneHref} className="pw-rsvp-phone">{SETKANI.contactPhone}</a>
            <span className="pw-rsvp-note">
              Kdybyste nestíhali nebo nás nemohli najít, stačí <a href={phoneHref}>zavolat</a> nebo <a href={smsHref}>napsat</a>.
            </span>
          </dd>
        </div>
      )}
    </dl>
  );
}

export function CalendarButtons() {
  return (
    <div className="pw-rsvp-actions">
      <a className="btn btn-black" href={googleCalendarUrl()} target="_blank" rel="noopener noreferrer">Přidat do Google Kalendáře</a>
      <a className="btn btn-ghost" href={`${SETKANI_PATH}/kalendar.ics`}>Apple a Outlook</a>
    </div>
  );
}

export function BadLink() {
  return (
    <p className="pw-rsvp-text">
      Zkuste ho prosím otevřít znovu přímo z e-mailu. Kdyby to pořád nešlo, zavolejte nám na <a href={phoneHref}>{SETKANI.contactPhone}</a> nebo
      odpovězte na e-mail, který vám od nás přišel.
    </p>
  );
}

export function Closed() {
  return (
    <p className="pw-rsvp-text">
      Odpovědi jsme sbírali do začátku akce. Kdybyste nás potřebovali zastihnout, volejte na <a href={phoneHref}>{SETKANI.contactPhone}</a>.
    </p>
  );
}

export function SaveError() {
  return <p className="alert alert-err">Odpověď se nepodařilo uložit. Zkuste to prosím za chvíli znovu, nebo nám zavolejte na {SETKANI.contactPhone}.</p>;
}

/** On the "coming" page: sign the non-disclosure agreement, or download the signed copy. */
export function NdaStatus({ token, signedAt }: { token: string; signedAt: string | null }) {
  if (signedAt) {
    const date = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(signedAt));
    return (
      <div className="sk-nda-status is-done">
        <p>
          <strong>Dohodu o mlčenlivosti máte podepsanou</strong> ({date}).
        </p>
        <a href={`${SETKANI_PATH}/nda/pdf?t=${token}`}>Stáhnout PDF</a>
      </div>
    );
  }
  return (
    <div className="sk-nda-status">
      <p>
        <strong>Ještě prosím podepište dohodu o mlčenlivosti.</strong> Na ukázce uvidíte prototypy, které zatím nejsou veřejné. Zabere to minutu.
      </p>
      <Link className="btn btn-black" href={`${SETKANI_PATH}/nda?t=${token}`}>
        Podepsat dohodu
      </Link>
    </div>
  );
}
