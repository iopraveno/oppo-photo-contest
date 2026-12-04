import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getUser, isAdminEmail, isPhotowalkAdminEmail, isSurveyAdminEmail } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Bez přístupu', robots: { index: false, follow: false } };

export default async function NoAccessPage() {
  const user = await getUser();
  if (!user) redirect('/prihlaseni?next=/admin');
  // Anyone who runs at least one activity lands on the overview, which shows only what they may open.
  if (isAdminEmail(user.email) || isPhotowalkAdminEmail(user.email) || isSurveyAdminEmail(user.email)) redirect('/admin');

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 720 }}>
        <h1 className="h2">Tenhle e-mail nemá přístup do administrace</h1>
        <p className="lead" style={{ marginTop: 20 }}>
          Jsi přihlášený jako <strong>{user.email}</strong>. Do administrace smí jen e-maily uvedené v proměnné ADMIN_EMAILS ve
          Vercelu, jen k přihláškám na photo walk e-maily v PHOTOWALK_ADMIN_EMAILS (víc adres odděl čárkou). Po úpravě je
          potřeba dát Redeploy.
        </p>
        <form action="/odhlasit" method="post" style={{ marginTop: 28 }}>
          <button type="submit" className="btn btn-black">Odhlásit a přihlásit jiným e-mailem</button>
        </form>
      </div>
    </section>
  );
}
