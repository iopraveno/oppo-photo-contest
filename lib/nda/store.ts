import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/env';

export const NDA_TABLE = 'setkani_nda';

export type NdaRecord = {
  invite_id: string;
  name: string;
  birth_date: string;
  email: string;
  place: string;
  signature: string;
  signed_at: string;
  ip: string | null;
  user_agent: string | null;
  doc_version: string;
  doc_hash: string;
};

/** Without the signature image, for lists. */
export type NdaSummary = Omit<NdaRecord, 'signature' | 'ip' | 'user_agent'>;

/** True once supabase/setkani-nda.sql has run. */
export async function ndaReady() {
  if (!isSupabaseConfigured()) return false;
  const { error } = await createAdminClient().from(NDA_TABLE).select('invite_id').limit(1);
  return !error;
}

export async function getNda(inviteId: string): Promise<NdaRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await createAdminClient().from(NDA_TABLE).select('*').eq('invite_id', inviteId).maybeSingle();
  if (error) return null;
  return (data as NdaRecord) ?? null;
}

/** Every signed agreement, keyed by invite id (no signature images, so the admin page stays light). */
export async function listNdas(): Promise<Map<string, NdaSummary>> {
  const map = new Map<string, NdaSummary>();
  if (!isSupabaseConfigured()) return map;
  const { data, error } = await createAdminClient()
    .from(NDA_TABLE)
    .select('invite_id, name, birth_date, email, place, signed_at, doc_version, doc_hash');
  if (error || !data) return map;
  (data as NdaSummary[]).forEach((n) => map.set(n.invite_id, n));
  return map;
}

/** When the guest signed, or null (light: no signature image). */
export async function ndaSignedAt(inviteId: string): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await createAdminClient().from(NDA_TABLE).select('signed_at').eq('invite_id', inviteId).maybeSingle();
  if (error || !data) return null;
  return (data as { signed_at: string }).signed_at;
}

export async function hasSignedNda(inviteId: string) {
  if (!isSupabaseConfigured()) return false;
  const { data, error } = await createAdminClient().from(NDA_TABLE).select('invite_id').eq('invite_id', inviteId).maybeSingle();
  return !error && Boolean(data);
}
