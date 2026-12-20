import 'server-only';
import { ORGANIZER, SETKANI, SETKANI_THANKS, SITE_URL } from './config';
import { NDA } from './nda/text';
import {
  atStart, dayLabel, dayLabelCap, googleCalendarUrl, inviteUrl, ndaPdfUrl, ndaUrl, onDay, onWeekday, pixelUrl, pollUrl, reminderUrl, SETKANI_URL, timeLabel, type Invite,
} from './setkani';
import type { Mail } from './mail';

// Table-based HTML so it renders the same in Gmail, Outlook and Apple Mail. Same look as the photo walk e-mails.

const F = "font-family:'OPPO Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const LOGO = `${SITE_URL}/img/photowalk/email/logo.png`;
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const ORANGE = '#F07C2E';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function layout(opts: { preheader: string; title: string; headline: string; body: string; footer?: string; pixel?: string; label?: string }) {
  return `<!DOCTYPE html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(opts.title)}</title>
<style>
  body{margin:0;padding:0;} table,td{border-collapse:collapse;} img{border:0;display:block;} a{text-decoration:none;}
  @media screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} .hl{font-size:38px !important;line-height:42px !important;} .stack{display:block !important;width:auto !important;} }
</style></head>
<body style="margin:0;padding:0;background-color:#E7E3DC;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(opts.preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table ${T} width="100%" style="background-color:#E7E3DC;"><tr><td align="center" style="padding:24px 0;">
<table ${T} width="600" style="width:600px;max-width:100%;">
  <tr><td class="px" style="background-color:#0E0E0D;padding:30px 40px 0 40px;">
    <table ${T} width="100%"><tr>
      <td><img src="${LOGO}" width="96" height="23" alt="OPPO" style="display:block;width:96px;height:23px;color:#F2EFEA;font-family:Arial,sans-serif;font-size:18px;font-weight:bold;"></td>
      <td align="right" style="${F}font-size:13px;line-height:18px;color:#9A958C;">${opts.label ?? 'Pozvánka'}&nbsp;&nbsp;<span style="color:${ORANGE};">&#9679;</span>&nbsp;&nbsp;Praha</td>
    </tr></table>
  </td></tr>
  <tr><td class="px" style="background-color:#0E0E0D;padding:64px 40px 56px 40px;">
    <div class="hl" style="${F}font-size:46px;line-height:50px;font-weight:700;letter-spacing:-1.2px;color:#F7F4EF;">${opts.headline}</div>
  </td></tr>
  <tr><td class="px" style="background-color:#FAF8F4;padding:44px 48px 44px 48px;">${opts.body}</td></tr>
  <tr><td class="px" style="background-color:#0E0E0D;padding:28px 48px 30px 48px;${F}font-size:12px;line-height:19px;color:#8A857C;">
    Máte dotaz? Stačí odpovědět na tento e-mail.<br>${esc(ORGANIZER.name)}, autorizovaný distributor značky OPPO pro ČR${opts.footer ?? ''}
  </td></tr>${opts.pixel ? `
  <tr><td style="font-size:0;line-height:0;"><img src="${opts.pixel}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;"></td></tr>` : ''}
</table>
</td></tr></table>
</body></html>`;
}

const h1 = (t: string) => `<h1 style="margin:0;${F}font-size:30px;line-height:36px;font-weight:700;letter-spacing:-0.6px;color:#141414;">${t}</h1>`;
const p = (t: string, top = 16) => `<p style="margin:0;padding-top:${top}px;${F}font-size:16px;line-height:26px;color:#2A2825;">${t}</p>`;
const muted = (t: string, top = 16) => `<p style="margin:0;padding-top:${top}px;${F}font-size:14px;line-height:22px;color:#5F5A53;">${t}</p>`;

function details(rows: [string, string][]) {
  const tr = rows
    .map(
      ([k, v], i) => `<tr>
        <td class="stack" width="110" valign="top" style="width:110px;${i ? 'border-top:1px solid #DDD6CC;' : ''}padding:12px 0;${F}font-size:15px;line-height:22px;font-weight:700;color:#141414;">${k}</td>
        <td class="stack" valign="top" style="${i ? 'border-top:1px solid #DDD6CC;' : ''}padding:12px 0;${F}font-size:15px;line-height:22px;color:#2A2825;">${v}</td>
      </tr>`,
    )
    .join('');
  return `<table ${T} width="100%" style="margin-top:24px;background-color:#F0ECE5;"><tr><td style="padding:8px 24px;"><table ${T} width="100%">${tr}</table></td></tr></table>`;
}

function button(href: string, label: string, primary: boolean) {
  const bg = primary ? ORANGE : '#141414';
  const fg = primary ? '#141414' : '#F2EFEA';
  return `<a href="${href}" target="_blank" style="display:inline-block;background-color:${bg};color:${fg};${F}font-size:15px;line-height:20px;font-weight:700;padding:14px 26px;border-radius:999px;margin:0 8px 8px 0;">${label}</a>`;
}

const when = () => `${dayLabel()}, ${timeLabel()}`;
const where = () =>
  `${SETKANI.place}, ${SETKANI.address}<br><span style="color:#5F5A53;">${SETKANI.transport}</span> &nbsp;<a href="${SETKANI.mapsUrl}" target="_blank" style="color:#141414;text-decoration:underline;">Mapa</a>`;
const phoneRow = (note: string): [string, string] => [
  'Telefon',
  `<a href="tel:${SETKANI.contactPhone.replace(/\s/g, '')}" style="color:#141414;font-weight:700;text-decoration:none;">${SETKANI.contactPhone}</a><br><span style="color:#5F5A53;">${note}</span>`,
];
const noPhotosText = 'Novinky jsou zatím vývojové vzorky, proto je prosím nefoťte ani nenatáčejte. Díky za pochopení.';

/** Brevo puts the contact's e-mail here when the campaign goes out (works on the free plan, nothing to import). */
const BREVO_EMAIL = '{{ contact.EMAIL }}';

/**
 * The invitation. With a token: personal link to /setkani where one tap answers (sent from the admin).
 * For Brevo (`brevo`): the links carry the contact's e-mail, so one tap answers too, plus Brevo's unsubscribe link.
 */
export function inviteEmail(token: string, opts: { brevo?: boolean } = {}): Mail {
  const brevoUrl = (choice: 'ano' | 'ne') => `${SETKANI_URL}?e=${BREVO_EMAIL}&v=${choice}`;
  const yes = opts.brevo ? brevoUrl('ano') : inviteUrl(token, 'ano');
  const no = opts.brevo ? brevoUrl('ne') : inviteUrl(token, 'ne');
  const how =
    token || opts.brevo
      ? 'Tlačítko otevře stránku, kde odpověď jedním klepnutím potvrdíte.'
      : 'Tlačítko otevře stránku, kde stačí doplnit jméno a e-mail.';
  const intro =
    'chystáme dvě novinky, které zatím nejsou na trhu a mimo OPPO je skoro nikdo neviděl. Než je pustíme dál, chceme je ukázat malé skupině lidí, na jejichž názoru nám záleží.';
  const why = 'Budete je mít v ruce, vyzkoušíte si je a řeknete nám na rovinu, co se vám líbí, co byste změnili a komu byste je doporučili.';
  const body = `
    ${h1('Zveme vás na uzavřenou ukázku')}
    ${p('Dobrý den,', 22)}
    ${p(intro)}
    ${p(why)}
    ${details([
      ['Kdy', `${when()}`],
      ['Kde', where()],
    ])}
    <div style="padding-top:26px;">
      ${button(yes, 'Ano, přijdu', true)}
      ${button(no, 'Nemůžu', false)}
    </div>
    ${muted(`${how} Dejte nám prosím vědět co nejdřív, ať víme, s kolika lidmi počítat.`, 6)}
    ${muted(`Pozvánka je osobní, prosíme, nepřeposílejte ji.${SETKANI.noPhotos ? ` ${noPhotosText}` : ''}`, 24)}
    ${p('Těšíme se na vás,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    'Zveme vás na uzavřenou ukázku',
    '',
    'Dobrý den,',
    intro,
    why,
    '',
    `Kdy: ${when()}`,
    `Kde: ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport})`,
    `Mapa: ${SETKANI.mapsUrl}`,
    '',
    `Ano, přijdu: ${yes}`,
    `Nemůžu: ${no}`,
    '',
    `Pozvánka je osobní, prosíme, nepřeposílejte ji.${SETKANI.noPhotos ? ` ${noPhotosText}` : ''}`,
    '',
    'Těšíme se na vás,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: `Pozvánka: novinky OPPO, které ještě nikdo neviděl (${dayLabel()})`,
    html: layout({
      preheader: `${onDay().replace(/^./, (c) => c.toUpperCase())} ${atStart()} vám v Praze ukážeme dvě novinky, které zatím nejsou na trhu. Potvrďte prosím účast.`,
      title: 'Pozvánka na uzavřenou ukázku novinek OPPO',
      headline: 'Uvidíte to<br>jako první.',
      body,
      // Brevo fills in {{ unsubscribe }} itself when the campaign goes out.
      footer: opts.brevo ? '<br><a href="{{ unsubscribe }}" target="_blank" style="color:#8A857C;text-decoration:underline;">Odhlásit odběr</a>' : '',
      // Personal invitations note the first open in the admin (Brevo tracks its own).
      pixel: token && !opts.brevo ? pixelUrl(token, 'pozvanka') : undefined,
    }),
    text: opts.brevo ? `${text}

Odhlásit odběr: {{ unsubscribe }}` : text,
  };
}

/** Right after someone says yes through the form behind the shared link: the details and their own link to change the answer. */
export function confirmEmail(token: string, opts: { nda?: boolean } = {}): Mail {
  const change = inviteUrl(token, 'ne');
  const nda = opts.nda ? ndaUrl(token) : '';
  const intro = `díky, že přijdete. ${onDay().replace(/^./, (c) => c.toUpperCase())} ${atStart()} vám ve ${SETKANI.place} ukážeme dvě novinky, které zatím nejsou na trhu. Pár dní předem vám ještě pošleme krátkou připomínku.`;
  const body = `
    ${h1('Počítáme s vámi')}
    ${p('Dobrý den,', 22)}
    ${p(intro)}
    ${details([
      ['Kdy', `${when()}<br><span style="color:#5F5A53;">sraz ${atStart()}, začínáme včas</span>`],
      ['Kde', where()],
      phoneRow('kdybyste nestíhali nebo nás nemohli najít, stačí zavolat nebo napsat'),
    ])}
    ${nda ? p(`Na ukázce uvidíte prototypy, které zatím nejsou veřejné. Proto vás ještě prosíme o podpis krátké <strong>dohody o mlčenlivosti</strong>. Zabere to minutu: doplníte jméno a podepíšete se prstem nebo myší.`, 26) : ''}
    <div style="padding-top:26px;">
      ${nda ? button(nda, 'Podepsat dohodu', true) : ''}
      ${button(googleCalendarUrl(), 'Přidat do kalendáře', !nda)}
    </div>
    ${muted(`Plány se změnily? <a href="${change}" target="_blank" style="color:#141414;text-decoration:underline;">Dejte nám vědět tady</a>, stačí jedno klepnutí.`, 6)}
    ${SETKANI.noPhotos ? muted(noPhotosText, 24) : ''}
    ${p('Těšíme se na vás,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    'Počítáme s vámi',
    '',
    'Dobrý den,',
    intro,
    '',
    `Kdy: ${when()}, sraz ${atStart()}`,
    `Kde: ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport})`,
    `Mapa: ${SETKANI.mapsUrl}`,
    `Telefon: ${SETKANI.contactPhone}`,
    '',
    ...(nda ? ['Na ukázce uvidíte prototypy, které zatím nejsou veřejné. Proto vás ještě prosíme o podpis krátké dohody o mlčenlivosti:', nda, ''] : []),
    `Přidat do kalendáře: ${googleCalendarUrl()}`,
    `Plány se změnily? Dejte nám vědět tady: ${change}`,
    ...(SETKANI.noPhotos ? ['', noPhotosText] : []),
    '',
    'Těšíme se na vás,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: `Máte potvrzenou účast: ${dayLabel()} ${atStart()}`,
    html: layout({
      preheader: `Díky, že přijdete. Tady je všechno pohromadě, i odkaz pro případ, že by se plány změnily.`,
      title: 'Potvrzená účast na ukázce novinek OPPO',
      headline: `Uvidíme se<br>${`${onWeekday()} ${atStart()}`.replace(/(^| )(v|ve) /g, '$1$2&nbsp;')}.`,
      body,
    }),
    text,
  };
}

/** A few days before: confirm once more, so we know how many people to expect. */
export function reminderEmail(token: string, opts: { nda?: boolean } = {}): Mail {
  const yes = reminderUrl(token, 'ano');
  const ndaLine = opts.nda
    ? `Ještě od vás nemáme podepsanou dohodu o mlčenlivosti. <a href="${ndaUrl(token)}" target="_blank" style="color:#141414;text-decoration:underline;">Podepíšete ji tady</a> za minutu, nebo na místě u vstupu.`
    : '';
  const no = reminderUrl(token, 'ne');
  const lead = `díky, že jste potvrdili účast na uzavřené ukázce novinek OPPO. Už ${onDay()} ${atStart()} vám je ukážeme. Dejte nám prosím ještě jednou vědět, jestli to platí, ať víme, s kolika lidmi počítat.`;
  const body = `
    ${h1(`Platí ${dayLabel().split(' ')[0]}?`)}
    ${p('Dobrý den,', 22)}
    ${p(lead)}
    <div style="padding-top:26px;">
      ${button(yes, 'Ano, přijdu', true)}
      ${button(no, 'Nakonec nemůžu', false)}
    </div>
    ${muted('Tlačítko otevře stránku, kde odpověď jedním klepnutím potvrdíte. Kdyby se vám plány změnily, odpověď tam jde upravit.', 6)}
    ${ndaLine ? p(ndaLine, 22) : ''}
    ${details([
      ['Kdy', `${when()}<br><span style="color:#5F5A53;">sraz ${atStart()}, začínáme včas</span>`],
      ['Kde', where()],
      phoneRow('kdybyste nestíhali nebo nás nemohli najít, stačí zavolat nebo napsat'),
    ])}
    ${muted(`S sebou nic nepotřebujete, všechno bude na místě.${SETKANI.noPhotos ? ` ${noPhotosText}` : ''}`, 24)}
    ${p('Těšíme se,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    `Platí ${dayLabel().split(' ')[0]}?`,
    '',
    'Dobrý den,',
    lead,
    '',
    `Ano, přijdu: ${yes}`,
    `Nakonec nemůžu: ${no}`,
    '',
    ...(opts.nda ? [`Ještě od vás nemáme podepsanou dohodu o mlčenlivosti. Podepíšete ji tady: ${ndaUrl(token)}`, ''] : []),
    `Kdy: ${when()} (sraz ${atStart()})`,
    `Kde: ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport})`,
    `Mapa: ${SETKANI.mapsUrl}`,
    `Telefon: ${SETKANI.contactPhone} (kdybyste nestíhali nebo nás nemohli najít)`,
    '',
    'Těšíme se,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: `${dayLabelCap()}: platí, že přijdete?`,
    html: layout({
      preheader: 'Potvrďte prosím ještě jednou jedním klepnutím, že přijdete.',
      title: 'Platí, že přijdete?',
      headline: `Už ${onWeekday()}<br>${atStart()}.`,
      pixel: pixelUrl(token, 'pripominka'),
      body,
    }),
    text,
  };
}

/** Heads-up for the team when a guest who had said yes cancels, or someone changes their mind. */
export function changeNotifyEmail(
  i: Pick<Invite, 'name' | 'email'>,
  answer: 'yes' | 'no',
  stage: 'pozvanka' | 'pripominka' | 'odkaz',
  coming: number,
  fresh = false,
): Mail {
  const who = i.name || i.email;
  const from = stage === 'pozvanka' ? 'z pozvánky' : stage === 'pripominka' ? 'z připomínky' : 'z formuláře za odkazem v pozvánce z Brevo';
  const lines = [
    fresh ? (answer === 'no' ? `${who} nepřijde.` : `${who} přijde.`) : answer === 'no' ? `${who} nakonec nepřijde.` : `${who} nakonec přijde.`,
    `E-mail: ${i.email}`,
    `Odpověď ${from}.`,
    '',
    `Teď přijde ${coming} ${coming === 1 ? 'host' : coming >= 2 && coming <= 4 ? 'hosté' : 'hostů'}.`,
    `Přehled: ${SITE_URL}/admin/setkani`,
  ];
  return {
    to: '',
    subject: answer === 'no' ? `Ukázka novinek: ${who} nepřijde` : `Ukázka novinek: ${who} přijde`,
    html: `<div style="${F}font-size:15px;line-height:24px;color:#141414;">${lines.map((l) => esc(l)).join('<br>')}</div>`,
    text: lines.join('\n'),
  };
}

/** Asks a guest who is coming to sign the non-disclosure agreement before the event. */
export function ndaRequestEmail(token: string): Mail {
  const url = ndaUrl(token);
  const lead = `díky, že ${onDay()} ${atStart()} přijdete na uzavřenou ukázku novinek OPPO. Uvidíte na ní prototypy, které zatím nejsou veřejné, a proto vás předem prosíme o podpis krátké dohody o mlčenlivosti.`;
  const how = 'Zabere to minutu: doplníte jméno, přečtete si dohodu a podepíšete se prstem nebo myší. Podepsanou kopii vám hned pošleme e-mailem.';
  const body = `
    ${h1('Ještě jeden podpis')}
    ${p('Dobrý den,', 22)}
    ${p(lead)}
    ${p(how)}
    <div style="padding-top:26px;">
      ${button(url, 'Podepsat dohodu', true)}
    </div>
    ${muted('Dohoda vám nebrání o ukázce mluvit. Říká hlavně, co můžete sdílet hned a co až po oficiálním představení. Kdo ji nestihne podepsat online, podepíše ji u vstupu.', 6)}
    ${details([
      ['Kdy', `${when()}<br><span style="color:#5F5A53;">sraz ${atStart()}, začínáme včas</span>`],
      ['Kde', where()],
      phoneRow('kdybyste nestíhali nebo nás nemohli najít, stačí zavolat nebo napsat'),
    ])}
    ${p('Těšíme se,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    'Ještě jeden podpis',
    '',
    'Dobrý den,',
    lead,
    how,
    '',
    `Podepsat dohodu: ${url}`,
    '',
    'Kdo ji nestihne podepsat online, podepíše ji u vstupu.',
    '',
    `Kdy: ${when()} (sraz ${atStart()})`,
    `Kde: ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport})`,
    `Telefon: ${SETKANI.contactPhone}`,
    '',
    'Těšíme se,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: 'Před nedělí: podepište prosím dohodu o mlčenlivosti',
    html: layout({
      preheader: 'Minuta práce: jméno, podpis prstem nebo myší a máte hotovo.',
      title: 'Dohoda o mlčenlivosti k ukázce novinek OPPO',
      headline: 'Dohoda<br>o mlčenlivosti.',
      body,
    }),
    text,
  };
}

/** Right after signing: the signed copy goes as an attachment (added by the caller), with a link to download it again. */
export function ndaSignedEmail(token: string): Mail {
  const pdf = ndaPdfUrl(token);
  const body = `
    ${h1('Dohoda je podepsaná')}
    ${p('Dobrý den,', 22)}
    ${p(`děkujeme za podpis. V příloze je podepsaná dohoda o mlčenlivosti k uzavřené ukázce novinek OPPO, uložte si ji prosím. Stáhnout si ji můžete i <a href="${pdf}" target="_blank" style="color:#141414;text-decoration:underline;">tady</a>.`)}
    ${details([
      ['Kdy', `${when()}<br><span style="color:#5F5A53;">sraz ${atStart()}, začínáme včas</span>`],
      ['Kde', where()],
      phoneRow('kdybyste nestíhali nebo nás nemohli najít, stačí zavolat nebo napsat'),
    ])}
    ${muted(`Kdybyste si nebyli jistí, co o ukázce smíte sdílet, napište nám na ${NDA.questionsEmail}.`, 24)}
    ${p('Těšíme se,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    'Dohoda je podepsaná',
    '',
    'Dobrý den,',
    'děkujeme za podpis. V příloze je podepsaná dohoda o mlčenlivosti k uzavřené ukázce novinek OPPO, uložte si ji prosím.',
    `Stáhnout si ji můžete i tady: ${pdf}`,
    '',
    `Kdy: ${when()} (sraz ${atStart()})`,
    `Kde: ${SETKANI.place}, ${SETKANI.address} (${SETKANI.transport})`,
    `Telefon: ${SETKANI.contactPhone}`,
    '',
    'Těšíme se,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: 'Podepsaná dohoda o mlčenlivosti: ukázka novinek OPPO',
    html: layout({ preheader: 'Podepsaná dohoda je v příloze.', title: 'Podepsaná dohoda o mlčenlivosti', headline: 'Díky,<br>máte hotovo.', body }),
    text,
  };
}

/** Copy for the team: who signed, with the PDF attached by the caller. */
export function ndaTeamEmail(i: { name: string; email: string }, signed: number, coming: number): Mail {
  const lines = [
    `${i.name} (${i.email}) podepsal(a) dohodu o mlčenlivosti. PDF je v příloze.`,
    `Podepsáno: ${signed} z ${coming}, kdo má přijít.`,
    `Přehled: ${SITE_URL}/admin/setkani`,
  ];
  return {
    to: '',
    subject: `NDA podepsáno: ${i.name}`,
    html: `<div style="${F}font-size:15px;line-height:24px;color:#141414;">${lines.map((l) => esc(l)).join('<br>')}</div>`,
    text: lines.join('\n'),
  };
}

/**
 * After the preview: thanks, the discount code for the e-shop and one question with two buttons.
 * Each button opens /setkani/anketa, which saves the answer straight away (one click, nothing else to do).
 */
export function thanksEmail(token: string): Mail {
  const { code, eshopUrl, offers } = SETKANI_THANKS;
  const pick256 = pollUrl(token, '256');
  const pick512 = pollUrl(token, '512');
  const lead = 'ještě jednou díky, že jste v neděli přišli na uzavřenou ukázku a řekli nám na rovinu, co si o novinkách myslíte. Vaše postřehy posíláme přímo do OPPO.';
  const offerRows = offers.length
    ? `<table ${T} width="100%" style="margin-top:16px;">${offers
        .map(
          ([what, how], i) => `<tr>
        <td style="${i ? 'border-top:1px solid #3A3733;' : ''}padding:10px 0;${F}font-size:15px;line-height:22px;color:#F2EFEA;">${esc(what)}</td>
        <td align="right" style="${i ? 'border-top:1px solid #3A3733;' : ''}padding:10px 0 10px 16px;${F}font-size:15px;line-height:22px;font-weight:700;color:${ORANGE};white-space:nowrap;">${esc(how)}</td>
      </tr>`,
        )
        .join('')}</table>`
    : '';
  const voucher = `<table ${T} width="100%" style="margin-top:24px;background-color:#0E0E0D;border-radius:14px;"><tr><td style="padding:24px 28px;${F}">
      <div style="font-size:13px;line-height:18px;color:#9A958C;">Slevový kód na e-shop OPPO</div>
      <div style="padding-top:6px;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:30px;line-height:36px;font-weight:700;letter-spacing:3px;color:#FFFFFF;">${esc(code)}</div>
      ${offerRows}
    </td></tr></table>`;
  const question = 'Kdyby široký telefon, který jste měli v ruce, byl i ve verzi s 256 GB o 5 000 Kč levnější, kterou byste si vybrali?';
  const body = `
    ${h1('Díky, že jste přišli')}
    ${p('Dobrý den,', 22)}
    ${p(lead)}
    ${p('Jako poděkování pro vás máme slevový kód na e-shop OPPO.')}
    ${voucher}
    <div style="padding-top:22px;">${button(eshopUrl, 'Nakupovat na e-shopu OPPO', false)}</div>
    ${muted('Kód stačí zadat při objednávce.', 4)}
    <div style="margin-top:34px;padding-top:28px;border-top:1px solid #DDD6CC;">
      <div style="${F}font-size:20px;line-height:28px;font-weight:700;color:#141414;">Ještě jedna rychlá otázka</div>
      ${p(question.replace('5 000 Kč', '5&nbsp;000&nbsp;Kč').replace('256 GB', '256&nbsp;GB'), 10)}
      <div style="padding-top:20px;">
        ${button(pick256, '256&nbsp;GB, o&nbsp;5&nbsp;000&nbsp;Kč levněji', true)}
        ${button(pick512, 'Radši 512&nbsp;GB', true)}
      </div>
      ${muted('Stačí kliknout na jedno tlačítko, odpověď se hned uloží.', 6)}
    </div>
    ${SETKANI.noPhotos ? muted('Novinky jsou dál pod dohodou o mlčenlivosti, kterou jste podepsali. Díky, že je zatím necháte mezi námi.', 28) : ''}
    ${p('Ještě jednou díky,<br><strong>tým OPPO Česko</strong>', 24)}`;
  const text = [
    'Díky, že jste přišli',
    '',
    'Dobrý den,',
    lead,
    '',
    'Jako poděkování pro vás máme slevový kód na e-shop OPPO.',
    `Slevový kód: ${code}`,
    ...offers.map(([what, how]) => `- ${what}: ${how}`),
    `E-shop: ${eshopUrl}`,
    'Kód stačí zadat při objednávce.',
    '',
    'Ještě jedna rychlá otázka:',
    question,
    `256 GB, o 5 000 Kč levněji: ${pick256}`,
    `Radši 512 GB: ${pick512}`,
    '',
    'Novinky jsou dál pod dohodou o mlčenlivosti, kterou jste podepsali. Díky, že je zatím necháte mezi námi.',
    '',
    'Ještě jednou díky,',
    'tým OPPO Česko',
  ].join('\n');
  return {
    to: '',
    subject: `Díky za neděli: váš slevový kód ${code} a jedna otázka`,
    html: layout({
      preheader: `Slevový kód ${code} na e-shop OPPO a jedna otázka na jedno kliknutí.`,
      title: 'Díky za ukázku novinek OPPO',
      headline: 'Díky<br>za neděli.',
      label: 'Poděkování',
      body,
    }),
    text,
  };
}
