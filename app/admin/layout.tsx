import type { ReactNode } from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { getUser } from '@/lib/auth';
import { visibleActivities } from '@/lib/admin-activities';
import { adminLang } from '@/lib/admin-lang-server';
import { BrandLogo } from '@/components/Logo';
import AdminSide from '@/components/admin/AdminSide';

// Own chrome for the whole admin: a menu of everything we have run, no contest header or footer.
// Each page still checks its own permission; the menu only shows what this person may open.

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getUser();
  const { lang, t } = await adminLang();
  const list = visibleActivities(user?.email, lang);
  if (!user || list.length === 0) return <div className="adm-plain">{children}</div>;

  return (
    <div className="adm" lang={lang}>
      <Suspense fallback={<aside className="adm-side" />}>
        <AdminSide
          lang={lang}
          activities={list}
          brand={
            <div className="adm-brand-id">
              <Link href="/admin" aria-label={t('Přehled akcí', 'All activities')}><BrandLogo brand="oppo" height={18} /></Link>
              <span>{t('Administrace', 'Admin')}</span>
            </div>
          }
          user={
            <div className="adm-user">
              <span className="adm-user-mail" title={user.email}>{user.email}</span>
              <div className="adm-user-links">
                <Link href="/">{t('Web soutěže', 'Contest website')}</Link>
                <form action="/odhlasit" method="post"><button type="submit">{t('Odhlásit', 'Sign out')}</button></form>
              </div>
            </div>
          }
        />
      </Suspense>
      <div className="adm-main">{children}</div>
    </div>
  );
}
