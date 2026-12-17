// Text of the non-disclosure agreement for the closed preview, word for word from
// "NDA_zakaznici_ukazka_20-12-2026.docx", plus the participant's date of birth (cover, § 6 odst. 3, signature block). Used by the signing page, the PDF and the document hash,
// so all three always show the same wording. **bold** marks the defined terms, as in the Word file.

export const NDA = {
  /** Bump when the wording changes, so every signed copy says which text it was. */
  version: '2026-12-17b',
  title: 'Dohoda o mlčenlivosti',
  company: {
    name: 'JSwin s.r.o.',
    address: 'Na Pankráci 1618/30, Nusle (Praha 4), 140 00 Praha',
    /** Who signs for JSwin (shown in the signature block). Empty = a blank line to sign by hand. */
    signatory: 'Jiabin Yang',
    role: 'jednatel',
    place: 'Praha',
  },
  /** § 4 odst. 5: where the participant asks what they may share. */
  questionsEmail: 'ahoj@opposoutez.cz',
  /** § 4 odst. 1: whether participants may say the new phones include a wide format. */
  wideFormat: false,
} as const;

export type NdaPara = { text: string; items?: string[] };
export type NdaSection = { title: string; paras: NdaPara[] };

export const NDA_INTRO =
  'OPPO zve Účastníka na uzavřenou ukázku nových chytrých telefonů OPPO plánovaných na rok 2027 (dále jen „**Produkty**“), která proběhne 20. prosince 2026 v Praze (dále jen „**Ukázka**“). Na Ukázce Účastník uvidí předprodukční prototypy a informace, které zatím nejsou veřejné. OPPO chce, aby Účastník mohl o Ukázce mluvit a sdílet ji, ale jen v mezích této dohody. Proto se strany dohodly takto:';

export function ndaSections(): NdaSection[] {
  return [
    {
      title: 'Důvěrné informace',
      paras: [
        {
          text: 'Důvěrné informace jsou všechny informace o Produktech, které Účastník na Ukázce nebo v souvislosti s ní uvidí, uslyší nebo dostane, zejména jejich názvy a interní kódová označení, design, technické parametry, ceny a termíny uvedení na trh, a také samotné prototypy (dále jen „**Důvěrné informace**“).',
        },
      ],
    },
    {
      title: 'Povinnost mlčenlivosti',
      paras: [
        { text: 'Účastník Důvěrné informace nikomu nesdělí a nezveřejní, s výjimkou toho, co dovoluje § 3 a § 4.' },
        { text: 'Na Ukázce Účastník nebude fotit, natáčet ani nahrávat zvuk.' },
        { text: 'Účastník nebude Důvěrné informace používat k jinému účelu než k účasti na Ukázce, zejména je nebude prodávat ani využívat k podnikání.' },
      ],
    },
    {
      title: 'Výjimky',
      paras: [
        {
          text: 'Povinnost mlčenlivosti se nevztahuje na informace,',
          items: [
            'které jsou nebo se stanou veřejně známými, aniž by Účastník porušil tuto dohodu, zejména poté, co je OPPO oficiálně zveřejní,',
            'které smí Účastník sdílet podle § 4,',
            'jejichž sdělení OPPO předem písemně odsouhlasí, a to i e-mailem,',
            'které musí Účastník sdělit na základě zákona nebo rozhodnutí soudu či jiného úřadu.',
          ],
        },
      ],
    },
    {
      title: 'Co smí Účastník sdílet',
      paras: [
        {
          text: `Ode dne Ukázky smí Účastník kdekoliv, včetně sociálních sítí, sdílet, že byl na uzavřené ukázce OPPO v Praze, že OPPO chystá na rok 2027 nové telefony pro český a slovenský trh${NDA.wideFormat ? ', a to i v novém širokém formátu' : ''}, a své obecné dojmy z Ukázky.`,
        },
        { text: 'Pokud Účastník příspěvek na sociálních sítích označí účtem @oppo_cesko, OPPO ho může sdílet dál.' },
        {
          text: 'Názvy, parametry, design, fotografie, videa, ceny a termíny Produktů smí Účastník sdílet až poté, co je OPPO oficiálně zveřejní, a jen v rozsahu, v jakém je OPPO zveřejnilo.',
        },
        {
          text: 'Ani poté nebude Účastník zveřejňovat informace o konkrétních prototypech z Ukázky (vzhled, software ani výkon), protože se mohou lišit od finálních výrobků.',
        },
        {
          text: `Pokud si Účastník není jistý, co smí sdílet, může se zeptat e-mailem na adrese ${NDA.questionsEmail}. Písemné potvrzení od OPPO platí jako souhlas podle § 3 odst. 1 písm. c).`,
        },
      ],
    },
    {
      title: 'Trvání dohody',
      paras: [
        { text: 'Dohoda nabývá účinnosti podpisem obou stran.' },
        { text: 'Povinnost mlčenlivosti trvá, dokud OPPO informace o Produktech oficiálně nezveřejní, nejdéle však dva (2) roky od podpisu této dohody.' },
      ],
    },
    {
      title: 'Rozhodné právo a ostatní ujednání',
      paras: [
        { text: 'Tato dohoda se řídí právem České republiky. Případné spory rozhodují obecné soudy České republiky.' },
        { text: 'Poruší-li Účastník tuto dohodu, může OPPO požadovat náhradu škody podle zákona.' },
        {
          text: 'OPPO zpracovává jméno, datum narození, e-mail a podpis Účastníka jen pro účely této dohody a organizace Ukázky, v souladu s předpisy o ochraně osobních údajů.',
        },
        { text: 'Tato dohoda nezakládá žádný závazek ke koupi Produktů ani jiné povinnosti nad rámec mlčenlivosti.' },
      ],
    },
  ];
}

/** Splits "a **b** c" into plain and bold parts. */
export function richParts(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) => (part.startsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }));
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export const itemLabel = (n: number) => `${LETTERS[n]})`;

/** The whole agreement as plain text, as signed: the basis of the document fingerprint. */
export function ndaPlainText(p: { name: string; birthDate: string; email: string; place: string; date: string }) {
  const lines = [
    NDA.title.toUpperCase(),
    'mezi',
    p.name,
    `nar. ${p.birthDate}`,
    'dále jen „Účastník“',
    'a',
    NDA.company.name,
    NDA.company.address,
    'dále jen „OPPO“',
    '- společně dále jen „strany“ -',
    'Úvod',
    NDA_INTRO,
  ];
  ndaSections().forEach((s, i) => {
    lines.push(`§ ${i + 1} ${s.title}`);
    s.paras.forEach((para, j) => {
      lines.push(`${j + 1}. ${para.text}`);
      para.items?.forEach((item, k) => lines.push(`${itemLabel(k)} ${item}`));
    });
  });
  lines.push(`Účastník: ${p.place}, ${p.date}, ${p.name}, nar. ${p.birthDate}, ${p.email}`);
  lines.push(`${NDA.company.name}: ${NDA.company.place}, ${p.date}, ${NDA.company.signatory}, ${NDA.company.role}`);
  return lines.join('\n').replace(/\*\*/g, '');
}

/** "28. 4. 1997" or "1997-04-28" typed by the guest, as ISO "1997-04-28"; null if it is not a real date of birth. */
export function parseBirthDate(raw: string): string | null {
  const v = raw.trim();
  let d: number, m: number, y: number;
  const cz = v.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})$/);
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (cz) [d, m, y] = [Number(cz[1]), Number(cz[2]), Number(cz[3])];
  else if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const year = new Date().getFullYear();
  if (y < year - 110 || y > year - 10) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "1997-04-28" → "28. 4. 1997" */
export const czDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}. ${m}. ${y}`;
};
