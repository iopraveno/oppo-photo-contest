import 'server-only';
import { ORGANIZER, SETKANI, SITE_URL } from './config';
import { atStart, dayLabel, dayLabelCap, inviteUrl, onDay, onWeekday, reminderUrl, timeLabel, type Invite } from './setkani';
import type { Mail } from './mail';

// Table-based HTML so it renders the same in Gmail, Outlook and Apple Mail. Same look as the photo walk e-mails.

const F = "font-family:'OPPO Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const LOGO = `${SITE_URL}/img/photowalk/email/logo.png`;
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';
const ORANGE = '#F07C2E';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function layout(opts: { preheader: string; title: string; kicker: string; headline: string; body: string }) {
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
      <td align="right" style="${F}font-size:13px;line-height:18px;color:#9A958C;">Pozvánka&nbsp;&nbsp;<span style="color:${ORANGE};">&#9679;</span>&nbsp;&nbsp;Praha</td>
    </tr></table>
  </td></tr>
  <tr><td class="px" style="background-color:#0E0E0D;padding:64px 40px 56px 40px;">
    <div style="${F}font-size:13px;line-height:18px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${ORANGE};">${esc(opts.kicker)}</div>
    <div class="hl" style="padding-top:14px;${F}font-size:46px;line-height:50px;font-weight:700;letter-spacing:-1.2px;color:#F7F4EF;">${opts.headline}</div>
  </td></tr>
  <tr><td class="px" style="background-color:#FAF8F4;padding:44px 48px 44px 48px;">${opts.body}</td></tr>
  <tr><td class="px" style="background-color:#0E0E0D;padding:28px 48px 30px 48px;${F}font-size:12px;line-height:19px;color:#8A857C;">
    Máte dotaz? Stačí odpovědět na tento e-mail.<br>${esc(ORGANIZER.name)}, autorizovaný distributor značky OPPO pro ČR
  </td></tr>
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

function program() {
  const rows = SETKANI.program
    .map(
      (it, i) => `<tr>
        <td width="64" valign="top" style="width:64px;${i ? 'border-top:1px solid #DDD6CC;' : ''}padding:11px 0;${F}font-size:15px;line-height:22px;font-weight:700;color:#B5531A;">${it.time}</td>
        <td valign="top" style="${i ? 'border-top:1px solid #DDD6CC;' : ''}padding:11px 0;${F}font-size:15px;line-height:22px;color:#2A2825;">${esc(it.title)}</td>
      </tr>`,
    )
    .join('');
  return `<h2 style="margin:0;padding-top:34px;${F}font-size:20px;line-height:26px;font-weight:700;color:#141414;">Program</h2>
    <table ${T} width="100%" style="margin-top:6px;">${rows}</table>`;
}

const when = () => `${dayLabel()}, ${timeLabel()}`;
const where = () =>
  `${SETKANI.place}, ${SETKANI.address}<br><span style="color:#5F5A53;">${SETKANI.transport}</span> &nbsp;<a href="${SETKANI.mapsUrl}" target="_blank" style="color:#141414;text-decoration:underline;">Mapa</a>`;
const phoneRow = (note: string): [string, string] => [
  'Telefon',
  `<a href="tel:${SETKANI.contactPhone.replace(/\s/g, '')}" style="color:#141414;font-weight:700;text-decoration:none;">${SETKANI.contactPhone}</a><br><span style="color:#5F5A53;">${note}</span>`,
];
const noPhotosText = 'Novinky jsou zatím vývojové vzorky, proto je prosím nefoťte ani nenatáčejte. Díky za pochopení.';

/** The invitation: a personal link to /setkani where the guest answers. */
export function inviteEmail(token: string): Mail {
  const yes = inviteUrl(token, 'ano');
  const no = inviteUrl(token, 'ne');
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
    ${muted('Tlačítko otevře stránku, kde odpověď jedním klepnutím potvrdíte. Dejte nám prosím vědět co nejdřív, ať víme, s kolika lidmi počítat.', 6)}
    ${program()}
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
    'Program:',
    ...SETKANI.program.map((it) => `${it.time} ${it.title}`),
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
      kicker: 'Uzavřená ukázka',
      headline: 'Uvidíte to<br>jako první.',
      body,
    }),
    text,
  };
}

/** A few days before: confirm once more, so we know how many people to expect. */
export function reminderEmail(token: string): Mail {
  const yes = reminderUrl(token, 'ano');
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
      kicker: 'Připomínka',
      headline: `Už ${onWeekday()}<br>${atStart()}.`,
      body,
    }),
    text,
  };
}

/** Heads-up for the team when a guest who had said yes cancels, or someone changes their mind. */
export function changeNotifyEmail(i: Pick<Invite, 'name' | 'email'>, answer: 'yes' | 'no', stage: 'pozvanka' | 'pripominka', coming: number): Mail {
  const who = i.name || i.email;
  const lines = [
    answer === 'no' ? `${who} nakonec nepřijde.` : `${who} nakonec přijde.`,
    `E-mail: ${i.email}`,
    `Odpověď z ${stage === 'pozvanka' ? 'pozvánky' : 'připomínky'}.`,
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

