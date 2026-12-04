import type { ReactNode } from 'react';
import { activities, type ActivityKey } from '@/lib/admin-activities';
import { getAdminLang } from '@/lib/admin-lang-server';

// Same head on every admin page: title, the activity's status and date, a short note and the page's own links.

export default async function PageHead({ title, activity, meta, children, links }: { title: string; activity?: ActivityKey; meta?: ReactNode; children?: ReactNode; links?: ReactNode }) {
  const a = activity ? activities(new Date(), await getAdminLang()).find((x) => x.key === activity) : undefined;
  return (
    <header className="adm-head">
      <h1>{title}</h1>
      {(a || meta) && (
        <div className="adm-head-meta">
          {a && <span className={`adm-status adm-status-${a.status.tone}`}>{a.status.label}</span>}
          {meta}
        </div>
      )}
      {children && <p className="muted">{children}</p>}
      {links && <div className="adm-head-links">{links}</div>}
    </header>
  );
}
