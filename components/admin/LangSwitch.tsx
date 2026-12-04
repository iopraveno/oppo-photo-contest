'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { LANG_COOKIE, type Lang } from '@/lib/admin-lang';

// CZ | EN in the admin. The choice lives in a cookie for a year, so the server renders the next page in that language.

export default function LangSwitch({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (next: Lang) => {
    if (next === lang || pending) return;
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  };
  return (
    <div className="adm-lang" role="group" aria-label={lang === 'en' ? 'Language' : 'Jazyk'} aria-busy={pending || undefined}>
      {(['cs', 'en'] as const).map((l) => (
        <button key={l} type="button" aria-pressed={lang === l} onClick={() => pick(l)} lang={l}>
          {l === 'cs' ? 'CZ' : 'EN'}
        </button>
      ))}
    </div>
  );
}
