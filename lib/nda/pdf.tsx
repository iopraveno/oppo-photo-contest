import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, Font, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { NDA, NDA_INTRO, czDate, itemLabel, ndaSections, richParts, type NdaPara } from './text';

// The agreement as a PDF, laid out like the Word original: logo on every page, a title page with the parties,
// the six sections, both signature blocks and, for a signed copy, a page with the record of the electronic signature.

const DIR = join(process.cwd(), 'lib', 'nda');
Font.register({
  family: 'OPPO Sans',
  fonts: [
    { src: join(DIR, 'fonts', 'OPPOSans-400.ttf'), fontWeight: 400 },
    { src: join(DIR, 'fonts', 'OPPOSans-600.ttf'), fontWeight: 600 },
  ],
});
// Czech words must not be split with English hyphenation rules.
Font.registerHyphenationCallback((word) => [word]);

let logo: Buffer | null = null;
const logoData = () => (logo ??= readFileSync(join(DIR, 'oppo-logo.png')));

export type NdaPdfInput = {
  id: string;
  name: string;
  /** ISO date; empty for a copy printed to fill in by hand. */
  birthDate: string;
  email: string;
  /** Empty for a copy printed to sign by hand. */
  place: string;
  signedAt: string | null;
  signature: string | null;
  audit?: {
    ip: string | null;
    userAgent: string | null;
    hash: string;
    version: string;
  };
};

const prague = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', ...opts });
export const ndaDate = (iso: string) => prague({ day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(iso));
const ndaDateTime = (iso: string) =>
  prague({
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso));

const INK = '#141414';
const MUTED = '#5f5a53';
const s = StyleSheet.create({
  page: {
    fontFamily: 'OPPO Sans',
    fontSize: 10.5,
    color: INK,
    paddingTop: 92,
    paddingBottom: 72,
    paddingHorizontal: 64,
  },
  logo: {
    position: 'absolute',
    top: 34,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  footLine: {
    position: 'absolute',
    bottom: 44,
    left: 64,
    right: 64,
    borderTopWidth: 0.6,
    borderTopColor: '#cfcac2',
  },
  footLeft: {
    position: 'absolute',
    bottom: 30,
    left: 64,
    fontSize: 8.5,
    color: MUTED,
  },
  footRight: {
    position: 'absolute',
    bottom: 30,
    left: 64,
    right: 64,
    fontSize: 8.5,
    color: MUTED,
    textAlign: 'right',
  },
  cover: { alignItems: 'center', textAlign: 'center', paddingTop: 40 },
  title: {
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: 0.6,
    marginBottom: 36,
  },
  party: { fontSize: 13, fontWeight: 600, marginTop: 14 },
  centered: { textAlign: 'center', marginTop: 14 },
  h: {
    fontSize: 11.5,
    fontWeight: 600,
    textAlign: 'center',
    marginTop: 22,
    marginBottom: 10,
  },
  para: { flexDirection: 'row', marginBottom: 7 },
  num: { width: 22 },
  body: { flex: 1, textAlign: 'justify', lineHeight: 1.18 },
  item: { flexDirection: 'row', marginLeft: 22, marginBottom: 5 },
  itemNum: { width: 18 },
  signs: { flexDirection: 'row', marginTop: 30, gap: 28 },
  sign: { flex: 1 },
  signHead: { fontWeight: 600, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 },
  label: { width: 62, color: MUTED },
  value: {
    flex: 1,
    borderBottomWidth: 0.6,
    borderBottomColor: '#9a958c',
    paddingBottom: 2,
    minHeight: 16,
  },
  signatureBox: {
    flex: 1,
    height: 58,
    borderBottomWidth: 0.6,
    borderBottomColor: '#9a958c',
    justifyContent: 'flex-end',
  },
  signatureImg: {
    height: 54,
    objectFit: 'contain',
    objectPosition: 'left bottom',
  },
  placeDate: {
    marginTop: 2,
    minHeight: 16,
    borderBottomWidth: 0.6,
    borderBottomColor: '#9a958c',
    paddingBottom: 2,
  },
  eSign: { fontSize: 9.5, color: MUTED, paddingBottom: 3 },
  auditTitle: { fontSize: 13, fontWeight: 600, marginBottom: 14 },
  auditRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#e2ddd5',
    paddingVertical: 6,
  },
  auditKey: { width: 150, color: MUTED, lineHeight: 1.15 },
  auditVal: { flex: 1, lineHeight: 1.15 },
  small: { fontSize: 8.5, color: MUTED, marginTop: 14, lineHeight: 1.45 },
});

function Rich({ text }: { text: string }) {
  return (
    <>
      {richParts(text).map((p, i) => (
        <Text key={i} style={p.bold ? { fontWeight: 600 } : undefined}>
          {p.text}
        </Text>
      ))}
    </>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <View style={s.row}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value || ' '}</Text>
    </View>
  );
}

function Para({ p, n }: { p: NdaPara; n: number }) {
  return (
    <View wrap={false}>
      <View style={s.para}>
        <Text style={s.num}>{n}.</Text>
        <Text style={s.body}>
          <Rich text={p.text} />
        </Text>
      </View>
      {p.items?.map((item, k) => (
        <View key={k} style={s.item}>
          <Text style={s.itemNum}>{itemLabel(k)}</Text>
          <Text style={s.body}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function Footer({ name, numbered }: { name: string; numbered: boolean }) {
  return (
    <>
      <View style={s.footLine} fixed />
      <Text style={s.footLeft} fixed>
        {NDA.title} - {name}
      </Text>
      {numbered ? (
        <Text style={s.footRight} fixed render={({ pageNumber, totalPages }) => `Strana ${pageNumber} z ${totalPages}`} />
      ) : (
        <Text style={s.footRight} fixed>
          OPPO
        </Text>
      )}
    </>
  );
}

function Agreement({ d, numbered }: { d: NdaPdfInput; numbered: boolean }) {
  const date = d.signedAt ? ndaDate(d.signedAt) : '';
  const company = NDA.company;
  return (
    <>
      <Page size="A4" style={s.page}>
        <View style={s.logo} fixed>
          <Image src={{ data: logoData(), format: 'png' }} style={{ height: 17 }} />
        </View>
        <Footer name={d.name} numbered={numbered} />

        <View style={s.cover}>
          <Text style={s.title}>{NDA.title.toUpperCase()}</Text>
          <Text>mezi</Text>
          <Text style={s.party}>{d.name}</Text>
          <Text>nar. {d.birthDate ? czDate(d.birthDate) : '..............................'}</Text>
          <Text style={s.centered}>dále jen „Účastník“</Text>
          <Text style={{ marginTop: 22 }}>a</Text>
          <Text style={s.party}>{company.name}</Text>
          <Text>{company.address}</Text>
          <Text style={s.centered}>dále jen „OPPO“</Text>
          <Text style={{ marginTop: 22 }}>- společně dále jen „strany“ -</Text>
        </View>

        <View break>
          <Text style={s.h}>Úvod</Text>
          <Text style={{ textAlign: 'justify', lineHeight: 1.18 }}>
            <Rich text={NDA_INTRO} />
          </Text>
        </View>

        {ndaSections().map((sec, i) => (
          <View key={sec.title}>
            {/* The heading never ends a page on its own: it stays with the first paragraph. */}
            <View wrap={false}>
              <Text style={s.h}>
                § {i + 1} {sec.title}
              </Text>
              <Para p={sec.paras[0]} n={1} />
            </View>
            {sec.paras.slice(1).map((p, j) => (
              <Para key={j} p={p} n={j + 2} />
            ))}
          </View>
        ))}

        <View wrap={false} style={s.signs}>
          <View style={s.sign}>
            <Text style={s.signHead}>Účastník:</Text>
            <Text style={{ color: MUTED }}>Místo a datum:</Text>
            <Text style={s.placeDate}>{d.place ? `${d.place}, ${date}` : ' '}</Text>
            <View style={s.row}>
              <Text style={s.label}>Podpis:</Text>
              <View style={s.signatureBox}>{d.signature && <Image src={d.signature} style={s.signatureImg} />}</View>
            </View>
            <Field label="Jméno:" value={d.name} />
            <Field label="Narozen(a):" value={d.birthDate ? czDate(d.birthDate) : ''} />
              <Field label="E-mail:" value={d.email} />
          </View>

          <View style={s.sign}>
            <Text style={s.signHead}>{company.name}</Text>
            <Text style={{ color: MUTED }}>Místo a datum:</Text>
            <Text style={s.placeDate}>{d.signedAt ? `${company.place}, ${date}` : ' '}</Text>
            <View style={s.row}>
              <Text style={s.label}>Podpis:</Text>
              <View style={s.signatureBox}>{d.signedAt && company.signatory ? <Text style={s.eSign}>Podepsáno elektronicky</Text> : null}</View>
            </View>
            <Field label="Jméno:" value={company.signatory} />
            <Field label="Funkce:" value={company.role} />
          </View>
        </View>
      </Page>

      {d.signedAt && d.audit && (
        <Page size="A4" style={s.page}>
          <View style={s.logo} fixed>
            <Image src={{ data: logoData(), format: 'png' }} style={{ height: 17 }} />
          </View>
          <Footer name={d.name} numbered={numbered} />
          <Text style={s.auditTitle}>Záznam o elektronickém podpisu</Text>
          {[
            ['Dokument', `${NDA.title}, znění ${d.audit.version}`],
            ['Číslo dokumentu', d.id],
            ['Účastník', `${d.name}, nar. ${d.birthDate ? czDate(d.birthDate) : '-'}, ${d.email}`],
            ['Podepsáno', `${ndaDateTime(d.signedAt)} (čas v Praze), ${new Date(d.signedAt).toISOString()}`],
            [
              'Způsob podpisu',
              'Účastník otevřel dohodu přes osobní odkaz zaslaný na uvedený e-mail, vyplnil své údaje, potvrdil, že dohodu četl a souhlasí s ní, a připojil vlastnoruční podpis nakreslený na obrazovce.',
            ],
            ['IP adresa', d.audit.ip || '-'],
            ['Prohlížeč', d.audit.userAgent || '-'],
            ['Otisk dokumentu (SHA-256)', (d.audit.hash.match(/.{1,16}/g) ?? []).join(' ')],
            [
              `Za ${company.name}`,
              company.signatory
                ? `Podepsáno elektronicky: ${company.signatory}${company.role ? `, ${company.role}` : ''}, v okamžiku podpisu Účastníka.`
                : 'Podpis za OPPO se doplní zvlášť.',
            ],
          ].map(([k, v]) => (
            <View key={k} style={s.auditRow} wrap={false}>
              <Text style={s.auditKey}>{k}</Text>
              <Text style={s.auditVal}>{v}</Text>
            </View>
          ))}
          <Text style={s.small}>
            Otisk dokumentu je spočítaný ze znění dohody, údajů Účastníka, času podpisu a obrázku podpisu. Jakákoli změna kteréhokoli z nich by dala jiný otisk.
          </Text>
        </Page>
      )}
    </>
  );
}

/** One agreement, or several in one file (copies to print and sign by hand at the door). */
export async function ndaPdf(docs: NdaPdfInput[]): Promise<Buffer> {
  const numbered = docs.length === 1;
  return renderToBuffer(
    <Document title={NDA.title} author={NDA.company.name} subject={docs.length === 1 ? `${NDA.title} - ${docs[0].name}` : NDA.title} language="cs">
      {docs.map((d) => (
        <Agreement key={d.id} d={d} numbered={numbered} />
      ))}
    </Document>,
  );
}
