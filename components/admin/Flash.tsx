'use client';

import { useEffect, useState } from 'react';

// Result of the last admin action as a floating message, visible wherever the page is scrolled.
// Success hides itself after a while; an error stays until closed.

export default function Flash({ ok, err, closeLabel }: { ok?: string; err?: string; closeLabel: string }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!ok || err) return;
    const timer = setTimeout(() => setOpen(false), 8000);
    return () => clearTimeout(timer);
  }, [ok, err]);
  const text = err || ok;
  if (!open || !text) return null;
  return (
    <div className={`alert ${err ? 'alert-err' : 'alert-ok'} adm-flash`} role={err ? 'alert' : 'status'}>
      <p>{text}</p>
      <button type="button" onClick={() => setOpen(false)} aria-label={closeLabel}>×</button>
    </div>
  );
}
