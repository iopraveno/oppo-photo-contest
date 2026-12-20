'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { pickStorage } from './actions';

type Pick = '256' | '512';
const LABEL: Record<Pick, string> = { '256': '256 GB, o 5 000 Kč levněji', '512': '512 GB' };

/**
 * Saves the answer from the e-mail as soon as the page opens in a browser, so one click in the e-mail is all it takes.
 * Link checkers in company mail only fetch the page and run no script, so they save nothing.
 */
export default function AutoPick({ token, initial }: { token: string; initial: Pick }) {
  const [pick, setPick] = useState<Pick>(initial);
  const [state, setState] = useState<'saving' | 'saved' | 'error'>('saving');
  const [pending, start] = useTransition();
  const done = useRef(false);

  const save = (value: Pick) => {
    setPick(value);
    setState('saving');
    start(async () => {
      const res = await pickStorage(token, value).catch(() => ({ ok: false }));
      setState(res.ok ? 'saved' : 'error');
    });
  };

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    save(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const other: Pick = pick === '256' ? '512' : '256';
  return (
    <>
      <div className="sk-pick" aria-live="polite">
        <p className="sk-pick-label">Vaše odpověď</p>
        <p className="sk-pick-value">{LABEL[pick]}</p>
        <p className="small muted" style={{ margin: 0 }}>
          {state === 'saving' || pending ? 'Ukládám…' : state === 'saved' ? 'Uloženo. Díky!' : 'Odpověď se nepodařilo uložit. Zkuste to prosím znovu.'}
        </p>
      </div>
      <div className="pw-rsvp-actions">
        {state === 'error' ? (
          <button type="button" className="btn btn-black" onClick={() => save(pick)} disabled={pending}>Zkusit znovu</button>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => save(other)} disabled={pending}>
            Změnit na {other === '256' ? '256 GB, o 5 000 Kč levněji' : '512 GB'}
          </button>
        )}
      </div>
    </>
  );
}
