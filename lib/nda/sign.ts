import 'server-only';
import { createHash } from 'node:crypto';
import { NDA, czDate, ndaPlainText } from './text';
import { ndaDate, ndaPdf, type NdaPdfInput } from './pdf';
import type { NdaRecord } from './store';

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

/** Fingerprint of what was signed: the wording with the participant's details, the time and the signature image. */
export function ndaHash(p: { name: string; birthDate: string; email: string; place: string; signedAt: string; signature: string }) {
  const text = ndaPlainText({ name: p.name, birthDate: czDate(p.birthDate), email: p.email, place: p.place, date: ndaDate(p.signedAt) });
  return sha256([NDA.version, text, p.signedAt, sha256(p.signature)].join('\n'));
}

/** A PNG drawn on the signing page: right header, sensible size. */
export function isSignaturePng(dataUrl: string) {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix) || dataUrl.length > 700_000) return false;
  const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  return bytes.length > 200 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

export const pdfInput = (r: NdaRecord): NdaPdfInput => ({
  id: r.invite_id,
  name: r.name,
  birthDate: r.birth_date,
  email: r.email,
  place: r.place,
  signedAt: r.signed_at,
  signature: r.signature,
  audit: { ip: r.ip, userAgent: r.user_agent, hash: r.doc_hash, version: r.doc_version },
});

export const signedPdf = (r: NdaRecord) => ndaPdf([pdfInput(r)]);

/** "NDA-OPPO-Jana-Novakova.pdf" */
export function ndaFileName(name: string) {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `NDA-OPPO-${slug || 'ucastnik'}.pdf`;
}
