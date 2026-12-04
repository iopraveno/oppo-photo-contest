// Admin language: Czech by default, English when the admin_lang cookie says so.
// Safe to import from client components; reading the cookie on the server is in admin-lang-server.ts.

export type Lang = 'cs' | 'en';
export const LANG_COOKIE = 'admin_lang';

/** t('Czech text', 'English text') */
export type T = (cs: string, en: string) => string;
export const translator = (lang: Lang): T => (cs, en) => (lang === 'en' ? en : cs);

/** Typing this into the small box confirms a delete; the English admin also accepts "yes". */
export const confirmsDelete = (value: FormDataEntryValue | null) => {
  const v = String(value || '').trim().toLowerCase();
  return v === 'ano' || v === 'yes';
};

const TZ = 'Europe/Prague';

/** Dates in Prague time, in the admin's language. */
export function adminDates(lang: Lang) {
  const en = lang === 'en';
  const f = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(en ? 'en-GB' : 'cs-CZ', { timeZone: TZ, ...opts });
  const stamp = f({ day: 'numeric', month: en ? 'short' : 'numeric', hour: '2-digit', minute: '2-digit' });
  const stampSec = f({ day: 'numeric', month: en ? 'short' : 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const long = f({ day: 'numeric', month: 'long' });
  const day = f({ weekday: 'long', day: 'numeric', month: 'long' });
  const dm = f(en ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'numeric' });
  const clock = f({ hour: 'numeric', minute: '2-digit' });
  const fmt = (x: Intl.DateTimeFormat) => (iso: string | null | undefined) => (iso ? x.format(new Date(iso)) : '');
  return {
    /** "4. 12. 14:05" / "4 Dec, 14:05" */
    stamp: fmt(stamp),
    stampSec: fmt(stampSec),
    /** "20. prosince" / "20 December" */
    long: fmt(long),
    /** "neděle 20. prosince" / "Sunday 20 December" */
    day: fmt(day),
    /** "20. 12." / "20 Dec" */
    dm: (iso: string) => dm.format(new Date(iso)).replace(/\s/g, ' '),
    /** "14:00-16:00" */
    range: (start: string, end: string) => `${clock.format(new Date(start))}-${clock.format(new Date(end))}`,
    clock: fmt(clock),
  };
}
export type AdminDates = ReturnType<typeof adminDates>;
