'use server';

import { revalidatePath } from 'next/cache';
import { isStoragePick, SAMPLE_TOKEN, saveStoragePick } from '@/lib/setkani';

/** Saves the answer from the thank-you e-mail. Called by the page right after it opens, and by its buttons. */
export async function pickStorage(token: string, pick: string): Promise<{ ok: boolean }> {
  if (!isStoragePick(pick)) return { ok: false };
  // The admin's sample e-mail: show the thank-you, save nothing.
  if (token === SAMPLE_TOKEN) return { ok: true };
  const ok = await saveStoragePick(String(token).slice(0, 64), pick);
  if (ok) revalidatePath('/admin/setkani');
  return { ok };
}
