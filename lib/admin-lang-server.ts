import 'server-only';
import { cookies } from 'next/headers';
import { adminDates, LANG_COOKIE, translator, type Lang } from './admin-lang';

export async function getAdminLang(): Promise<Lang> {
  return (await cookies()).get(LANG_COOKIE)?.value === 'en' ? 'en' : 'cs';
}

/** Everything a page or action needs to speak the admin's language. */
export async function adminLang() {
  const lang = await getAdminLang();
  return { lang, t: translator(lang), d: adminDates(lang) };
}
