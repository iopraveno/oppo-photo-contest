'use client';

import { useState } from 'react';
import SubmitButton from '@/components/SubmitButton';
import { NDA, NDA_INTRO, czDate, itemLabel, ndaSections, parseBirthDate, richParts } from '@/lib/nda/text';
import SignaturePad from './SignaturePad';

// Details, the full text of the agreement (with the guest's name filled in as they type) and the signature.

function Rich({ text }: { text: string }) {
  return (
    <>
      {richParts(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export default function NdaForm({
  action,
  token,
  email,
  defaultName,
  defaultPlace,
  defaultBirth,
  error,
}: {
  action: (formData: FormData) => Promise<void>;
  token: string;
  email: string;
  defaultName: string;
  defaultPlace: string;
  defaultBirth: string;
  error?: string;
}) {
  const [name, setName] = useState(defaultName);
  const [place, setPlace] = useState(defaultPlace);
  const [birth, setBirth] = useState(defaultBirth);
  const birthIso = parseBirthDate(birth);
  const [signature, setSignature] = useState('');
  const [agree, setAgree] = useState(false);
  const missing = !name.trim()
    ? 'Doplňte prosím jméno a příjmení.'
    : !birthIso
      ? 'Doplňte prosím datum narození, třeba 28. 4. 1997.'
      : !place.trim() ? 'Doplňte prosím místo podpisu.' : !signature ? 'Podepište se prosím do pole pro podpis.' : !agree ? 'Potvrďte prosím, že s dohodou souhlasíte.' : '';

  return (
    <form action={action} className="form sk-form sk-nda">
      <input type="hidden" name="t" value={token} />
      <input type="hidden" name="signature" value={signature} />

      {error && <p className="alert alert-err">{error}</p>}

      <div className="sk-nda-fields">
        <div className="field">
          <label htmlFor="nda-name">Jméno a příjmení</label>
          <input id="nda-name" name="name" className="input" autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="nda-birth">Datum narození</label>
          <input
            id="nda-birth"
            name="birth"
            className="input"
            autoComplete="bday"
            inputMode="numeric"
            placeholder="např. 28. 4. 1997"
            required
            maxLength={20}
            value={birth}
            onChange={(e) => setBirth(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="nda-place">Místo podpisu</label>
          <input id="nda-place" name="place" className="input" autoComplete="address-level2" required maxLength={80} value={place} onChange={(e) => setPlace(e.target.value)} />
        </div>
      </div>
      <p className="small muted sk-nda-email">E-mail v dohodě: {email}</p>

      <div className="sk-nda-doc" tabIndex={0} aria-label="Znění dohody o mlčenlivosti">
        <p className="sk-nda-title">{NDA.title.toUpperCase()}</p>
        <p className="sk-nda-center">
          mezi <strong>{name.trim() || 'vaším jménem'}</strong>
          {birthIso ? `, nar. ${czDate(birthIso)}` : ''}, dále jen „Účastník“,
          <br />a <strong>{NDA.company.name}</strong>, {NDA.company.address}, dále jen „OPPO“
        </p>
        <h3>Úvod</h3>
        <p>
          <Rich text={NDA_INTRO} />
        </p>
        {ndaSections().map((sec, i) => (
          <section key={sec.title}>
            <h3>
              § {i + 1} {sec.title}
            </h3>
            <ol>
              {sec.paras.map((p, j) => (
                <li key={j}>
                  <Rich text={p.text} />
                  {p.items && (
                    <ul className="sk-nda-items">
                      {p.items.map((item, k) => (
                        <li key={k}>
                          <span>{itemLabel(k)}</span> {item}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <div className="field">
        <span className="sk-nda-label">Podpis</span>
        <SignaturePad onChange={setSignature} />
      </div>

      <label className="checkbox sk-nda-agree">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
        Dohodu jsem si přečetl(a), souhlasím s ní a podepisuji ji.
      </label>

      <div className="pw-rsvp-actions">
        <SubmitButton className="btn btn-black" disabled={Boolean(missing)}>
          Podepsat dohodu
        </SubmitButton>
      </div>
      {missing && <p className="small muted sk-nda-missing">{missing}</p>}
      <p className="small muted sk-note">
        Podepsanou dohodu vám hned pošleme e-mailem jako PDF. Kromě údajů výše uložíme čas podpisu, IP adresu a typ prohlížeče jako doklad, že jste dohodu podepsali
        vy.
      </p>
    </form>
  );
}
