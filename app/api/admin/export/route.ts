import { NextResponse, type NextRequest } from 'next/server';
import { getUser, isAdminEmail, isPhotowalkAdminEmail, isSurveyAdminEmail } from '@/lib/auth';
import { formatResponseAnswer, labelOf, type Answers } from '@/lib/survey';
import { listResponses, sourceLabel, versionByExport } from '@/lib/survey-data';
import { createAdminClient } from '@/lib/supabase/admin';
import { PHOTOWALK } from '@/lib/config';
import { finalAnswer, listInvites } from '@/lib/setkani';
import { listNdas } from '@/lib/nda/store';
import { LANG_COOKIE, translator } from '@/lib/admin-lang';
import { localizeDef } from '@/lib/survey-en';

function csv(rows: (string | number | boolean | null | undefined)[][]) {
  return rows
    .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\r\n');
}

export async function GET(request: NextRequest) {
  const user = await getUser();
  const typ = request.nextUrl.searchParams.get('typ');
  const survey = versionByExport(typ);
  const type = survey ? 'survey' : typ === 'hlasy' ? 'hlasy' : typ === 'photowalk' ? 'photowalk' : typ === 'setkani' ? 'setkani' : 'fotky';
  const allowed =
    type === 'photowalk' || type === 'setkani' ? isPhotowalkAdminEmail(user?.email) : type === 'survey' ? isSurveyAdminEmail(user?.email) : isAdminEmail(user?.email);
  if (!user || !allowed) return new NextResponse('Forbidden', { status: 403 });
  const supabase = createAdminClient();
  // Same language as the admin: English column names and labels when the admin is switched to English.
  const lang = request.cookies.get(LANG_COOKIE)?.value === 'en' ? 'en' : 'cs';
  const t = translator(lang);
  const yesNo = (v: boolean) => (v ? t('ano', 'yes') : t('ne', 'no'));
  let body: string;

  if (survey) {
    // One column per question; matrix questions get one column per row. Values are the labels people saw.
    const def = localizeDef(survey.def, lang);
    const earlier = t('Dřívější výběr bez pořadí', 'Earlier pick without order');
    const cols: { head: string; get: (a: Record<string, unknown>) => string }[] = [];
    for (const q of [...def.questions, ...(def.archivedQuestions ?? [])]) {
      if (q.kind === 'matrix') {
        for (const r of q.rows) {
          cols.push({
            head: `${q.short}: ${r.label}`,
            get: (a) => {
              const v = a[q.id] as Record<string, string> | undefined;
              return v?.[r.value] ? labelOf(q, v[r.value]) : '';
            },
          });
        }
      } else {
        cols.push({ head: q.short, get: (a) => formatResponseAnswer(q, a as Answers, earlier) });
        const check = q.kind === 'rank' ? q.check : undefined;
        if (check) cols.push({ head: check.short, get: (a) => (a[check.id] === 'ano' ? yesNo(true) : a[check.id] === 'ne' ? yesNo(false) : '') });
      }
    }
    const contactName = Boolean(def.meeting?.contactInOpenAnswers);
    const responses = ((await listResponses(def.slug)) ?? []).slice().reverse();
    body = csv([
      [
        t('odeslano', 'submitted'), t('zdroj', 'source'), t('zarizeni', 'device'), t('doba_s', 'duration_s'),
        ...cols.map((c) => c.head), ...def.open.map((o) => o.label),
        ...(def.meeting
          ? contactName
            ? [t('chce_na_setkani', 'wants_meeting'), t('email_setkani', 'meeting_email'), t('souhlas_setkani_cas', 'meeting_consent_at')]
            : [t('chce_na_setkani', 'wants_meeting'), 'email', t('souhlas', 'consent')]
          : []),
        ...(def.newsletter
          ? [
              t('email_novinky', 'newsletter_email'), t('souhlas_novinky', 'newsletter_consent'), t('souhlas_novinky_cas', 'newsletter_consent_at'),
              t('souhlas_novinky_verze', 'newsletter_consent_version'), t('souhlas_novinky_text', 'newsletter_consent_text'),
            ]
          : []),
      ],
      ...responses.map((r) => [
        r.created_at, sourceLabel(r.src, lang), r.device ?? '', r.duration_s ?? '',
        ...cols.map((c) => c.get(r.answers as Record<string, unknown>)),
        ...def.open.map((o) => r.open_answers?.[o.id] ?? ''),
        ...(def.meeting
          ? contactName
            ? [
                r.wants_meeting === null ? '' : yesNo(r.wants_meeting),
                r.open_answers?.meet_contact ?? '',
                r.open_answers?.meet_consent_at ?? '',
              ]
            : [r.wants_meeting === null ? '' : yesNo(r.wants_meeting), r.email ?? '', r.contact_consent ? yesNo(true) : '']
          : []),
        ...(def.newsletter
          ? [
              r.email ?? '',
              yesNo(r.contact_consent),
              r.open_answers?.newsletter_consent_at ?? '',
              r.open_answers?.newsletter_consent_version ?? '',
              r.open_answers?.newsletter_consent_text ?? '',
            ]
          : []),
      ]),
    ]);
  } else if (type === 'photowalk') {
    const { data } = await supabase
      .from('photowalk_signups')
      .select('*')
      .eq('event', PHOTOWALK.slug)
      .order('created_at', { ascending: true });
    body = csv([
      lang === 'en'
        ? ['name', 'email', 'phone', 'brand', 'model', 'status', 'signed_up', 'confirmed', 'email_sent', 'attendance', 'answered_at', 'reminder']
        : ['jmeno', 'email', 'telefon', 'znacka', 'model', 'stav', 'prihlaseno', 'potvrzeno', 'email_odeslan', 'ucast', 'odpoved', 'pripominka'],
      ...(data ?? []).map((s) => [
        s.name, s.email, s.phone, s.brand, s.model, s.status, s.created_at, s.confirmed_at, s.confirm_email_sent_at,
        s.attendance === 'yes' ? t('dorazi', 'coming') : s.attendance === 'no' ? t('nedorazi', 'not coming') : '', s.attendance_at ?? '', s.reminder_sent_at ?? '',
      ]),
    ]);
  } else if (type === 'setkani') {
    const ans = (a: string | null) => (a === 'yes' ? t('prijde', 'coming') : a === 'no' ? t('neprijde', 'not coming') : '');
    const ndas = await listNdas();
    body = csv([
      lang === 'en'
        ? ['name', 'email', 'source', 'invite_sent', 'invite_answer', 'invite_answer_at', 'reminder_sent', 'reminder_answer', 'reminder_answer_at', 'current', 'invite_opened', 'invite_page_opened', 'reminder_opened', 'reminder_page_opened', 'nda_signed_at', 'nda_name', 'nda_birth_date', 'nda_place', 'SETKANI_TOKEN']
        : ['jmeno', 'email', 'zdroj', 'pozvanka_odeslana', 'odpoved_pozvanka', 'odpoved_pozvanka_cas', 'pripominka_odeslana', 'odpoved_pripominka', 'odpoved_pripominka_cas', 'plati', 'pozvanka_otevrena', 'pozvanka_stranka', 'pripominka_otevrena', 'pripominka_stranka', 'nda_podepsano', 'nda_jmeno', 'nda_datum_narozeni', 'nda_misto', 'SETKANI_TOKEN'],
      ...(await listInvites()).map((i) => [
        i.name, i.email, i.source, i.invite_sent_at ?? '', ans(i.rsvp), i.rsvp_at ?? '', i.reminder_sent_at ?? '', ans(i.reconfirm), i.reconfirm_at ?? '', ans(finalAnswer(i)),
        i.invite_opened_at ?? '', i.invite_viewed_at ?? '', i.reminder_opened_at ?? '', i.reminder_viewed_at ?? '',
        ndas.get(i.id)?.signed_at ?? '', ndas.get(i.id)?.name ?? '', ndas.get(i.id)?.birth_date ?? '', ndas.get(i.id)?.place ?? '',
        // Personal link token.
        i.token,
      ]),
    ]);
  } else if (type === 'fotky') {
    const { data } = await supabase.from('entry_scores').select('*').order('votes', { ascending: false });
    body = csv([
      lang === 'en' ? ['author', 'link', 'shot_on_oppo', 'hidden', 'votes', 'added'] : ['autor', 'odkaz', 'shot_on_oppo', 'skryto', 'hlasy', 'pridano'],
      ...(data ?? []).map((e) => [e.author_handle, e.permalink, e.shot_on_oppo, e.hidden, e.votes, e.created_at]),
    ]);
  } else {
    const rows: (string | number | null)[][] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase
        .from('votes')
        .select('created_at, voter_email, ip_hash, entries(author_handle, permalink)')
        .order('created_at', { ascending: true })
        .range(from, from + 999);
      const page = (data ?? []) as unknown as {
        created_at: string;
        voter_email: string | null;
        ip_hash: string | null;
        entries: { author_handle: string; permalink: string } | null;
      }[];
      page.forEach((v) => rows.push([v.created_at, v.voter_email, v.ip_hash, v.entries?.author_handle ?? '', v.entries?.permalink ?? '']));
      if (page.length < 1000) break;
    }
    body = csv([lang === 'en' ? ['time', 'email', 'ip_hash', 'author', 'link'] : ['cas', 'email', 'ip_hash', 'autor', 'odkaz'], ...rows]);
  }

  return new NextResponse('﻿' + body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${
        survey ? survey.file : type === 'photowalk' ? 'photowalk-prihlasky' : type === 'setkani' ? 'ukazka-novinek-hoste' : `lovci-svetla-${type}`
      }.csv"`,
    },
  });
}
