'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import type { Activity, NavLink } from '@/lib/admin-activities';
import { translator, type Lang, type T } from '@/lib/admin-lang';
import LangSwitch from './LangSwitch';

// Client part of the admin menu: only decides which link is the current page.

function isActive(link: NavLink, pathname: string, verze: string) {
  if (link.external) return false;
  if (pathname !== link.path) return false;
  return link.verze === undefined || link.verze === verze;
}

/** The whole side panel: on phones the menu folds behind a button and closes after each navigation. */
export default function AdminSide({ activities, brand, user, lang }: { activities: Activity[]; brand: ReactNode; user: ReactNode; lang: Lang }) {
  const t = translator(lang);
  const pathname = usePathname();
  const verze = useSearchParams().get('verze') ?? '';
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname, verze]);
  return (
    <aside className={`adm-side${open ? ' is-open' : ''}`}>
      <div className="adm-brand">
        {brand}
        <LangSwitch lang={lang} />
        <button type="button" className="adm-menu-btn" aria-expanded={open} aria-controls="adm-menu" onClick={() => setOpen((v) => !v)}>
          {open ? t('Zavřít', 'Close') : 'Menu'}
        </button>
      </div>
      <div className="adm-fold" id="adm-menu">
        <AdminNav activities={activities} pathname={pathname} verze={verze} t={t} />
        {user}
      </div>
    </aside>
  );
}

function AdminNav({ activities, pathname, verze, t }: { activities: Activity[]; pathname: string; verze: string; t: T }) {
  return (
    <nav className="adm-nav" aria-label={t('Administrace', 'Admin')}>
      <Link href="/admin" className={`adm-nav-home${pathname === '/admin' ? ' is-on' : ''}`} aria-current={pathname === '/admin' ? 'page' : undefined}>
        {t('Přehled akcí', 'All activities')}
      </Link>
      {activities.map((a) => {
        const groupOn = a.links.some((l) => isActive(l, pathname, verze));
        return (
          <div key={a.key} className={`adm-group${groupOn ? ' is-on' : ''}`}>
            <div className="adm-group-head">
              <span className="adm-group-title">{a.title}</span>
              <span className="adm-group-when">{a.when}</span>
            </div>
            <span className={`adm-status adm-status-${a.status.tone}`}>{a.status.label}</span>
            <ul>
              {a.links.map((l) => {
                const on = isActive(l, pathname, verze);
                return (
                  <li key={l.href}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>
                    ) : (
                      <Link href={l.href} className={on ? 'is-on' : undefined} aria-current={on ? 'page' : undefined}>{l.label}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
