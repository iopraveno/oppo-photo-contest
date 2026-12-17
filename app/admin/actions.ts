'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidHandle, normalizeHandle, parseInstagramUrl } from '@/lib/instagram';
import { CONTEST } from '@/lib/config';
import { adminLang } from '@/lib/admin-lang-server';
import { confirmsDelete } from '@/lib/admin-lang';

function back(params: Record<string, string>, path = '/admin/soutez'): never {
  redirect(`${path}?${new URLSearchParams({ ...params, n: Date.now().toString(36) }).toString()}`);
}

/** Week number of the contest (1, 2, 3…) for a date. */
function contestWeek(date: Date) {
  const start = new Date(CONTEST.start).getTime();
  return Math.floor((date.getTime() - start) / (7 * 24 * 60 * 60 * 1000)) + 1;
}

export async function addEntry(formData: FormData) {
  await requireAdmin();
  const { t } = await adminLang();
  const parsed = parseInstagramUrl(String(formData.get('url') || ''));
  const handle = normalizeHandle(String(formData.get('handle') || ''));
  const shotOnOppo = formData.get('oppo') === 'on';
  const force = formData.get('force') === 'on';

  if (!parsed) back({ err: t('Odkaz nevypadá jako příspěvek na Instagramu (instagram.com/p/… nebo /reel/…).', 'The link does not look like an Instagram post (instagram.com/p/… or /reel/…).') });
  if (!isValidHandle(handle)) back({ err: t('Zadej instagramové jméno autora (bez @).', "Enter the author's Instagram name (without @).") });

  const supabase = createAdminClient();

  const { data: existing } = await supabase.from('entries').select('id').eq('shortcode', parsed.shortcode).maybeSingle();
  if (existing) back({ err: t('Tenhle příspěvek už v galerii je.', 'This post is already in the gallery.') });

  if (!force) {
    const { data: byAuthor } = await supabase.from('entries').select('created_at').eq('author_handle', handle);
    const list = byAuthor ?? [];
    if (list.length >= CONTEST.maxEntriesPerPerson) {
      back({
        err: t(
          `@${handle} už má ${list.length} fotky, maximum je ${CONTEST.maxEntriesPerPerson}. Pokud chceš přesto přidat, zaškrtni „Přidat i přes limit“.`,
          `@${handle} already has ${list.length} photos, the maximum is ${CONTEST.maxEntriesPerPerson}. To add it anyway, tick "Add despite the limit".`,
        ),
      });
    }
    const thisWeek = contestWeek(new Date());
    if (list.some((e) => contestWeek(new Date(e.created_at as string)) === thisWeek)) {
      back({
        err: t(
          `@${handle} už má fotku z tohoto týdne. Pokud chceš přesto přidat, zaškrtni „Přidat i přes limit“.`,
          `@${handle} already has a photo from this week. To add it anyway, tick "Add despite the limit".`,
        ),
      });
    }
  }

  const { error } = await supabase.from('entries').insert({
    shortcode: parsed.shortcode,
    permalink: parsed.permalink,
    author_handle: handle,
    shot_on_oppo: shotOnOppo,
  });
  if (error) back({ err: `${t('Uložení se nepovedlo', 'Saving failed')}: ${error.message}` });

  revalidatePath('/', 'layout');
  back({ ok: t(`Fotka od @${handle} je v galerii.`, `The photo by @${handle} is in the gallery.`) });
}

export async function setHidden(formData: FormData) {
  await requireAdmin();
  const { t } = await adminLang();
  const id = String(formData.get('id') || '');
  const hidden = formData.get('hidden') === 'true';
  const supabase = createAdminClient();
  await supabase.from('entries').update({ hidden }).eq('id', id);
  revalidatePath('/', 'layout');
  back({ ok: hidden ? t('Fotka je skrytá.', 'The photo is hidden.') : t('Fotka je znovu vidět.', 'The photo is visible again.') });
}

export async function deleteEntry(formData: FormData) {
  await requireAdmin();
  const { t } = await adminLang();
  const id = String(formData.get('id') || '');
  if (!confirmsDelete(formData.get('confirm'))) back({ err: t('Pro smazání napiš do políčka „ano“.', 'To delete, type "yes" into the box.') });
  const supabase = createAdminClient();
  await supabase.from('entries').delete().eq('id', id);
  revalidatePath('/', 'layout');
  back({ ok: t('Fotka i její hlasy jsou smazané.', 'The photo and its votes are deleted.') });
}

export async function deleteVote(formData: FormData) {
  await requireAdmin();
  const { t } = await adminLang();
  const id = Number(formData.get('id'));
  const supabase = createAdminClient();
  await supabase.from('votes').delete().eq('id', id);
  revalidatePath('/', 'layout');
  back({ ok: t('Hlas je zrušený.', 'The vote is cancelled.') }, '/admin/hlasy');
}

export async function deleteVotesByIp(formData: FormData) {
  await requireAdmin();
  const { t } = await adminLang();
  const ipHash = String(formData.get('ip') || '');
  if (!ipHash) back({ err: t('Chybí IP.', 'IP missing.') }, '/admin/hlasy');
  const supabase = createAdminClient();
  const { count } = await supabase.from('votes').delete({ count: 'exact' }).eq('ip_hash', ipHash);
  revalidatePath('/', 'layout');
  back({ ok: t(`Zrušeno ${count ?? 0} hlasů z jedné IP adresy.`, `Cancelled ${count ?? 0} votes from one IP address.`) }, '/admin/hlasy');
}
