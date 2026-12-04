import Link from 'next/link';
import { formatAnswer, formatResponseAnswer, labelOf, type Question, type SurveyDef } from '@/lib/survey';
import {
  SURVEY_VERSIONS,
  adminHref,
  applyFilters,
  countMatrix,
  countOptions,
  countRank,
  countSources,
  median,
  sourceLabel,
  type SurveyFilters,
  type SurveyResponse,
} from '@/lib/survey-data';
import { BarList, ORDINAL, RankList, SHAPE_COLORS, StackedRows, type Column } from './Charts';
import { adminDates, translator, type Lang, type T } from '@/lib/admin-lang';
import s from './admin.module.css';

const TABLE_LIMIT = 300;

type TableColumn = { key: string; head: string; wrap: boolean; get: (r: SurveyResponse) => string };

/** Sheet-like columns: one per question, matrix questions split into one column per row, a ranking's tick box gets its own. */
function tableColumns(questions: Question[], t: T): TableColumn[] {
  return questions.flatMap((q): TableColumn[] => {
    if (q.kind === 'matrix') {
      return q.rows.map((row) => ({
        key: `${q.id}.${row.value}`,
        head: `${q.short}: ${row.label}`,
        wrap: false,
        get: (r) => {
          const v = r.answers[q.id];
          const cell = v && typeof v === 'object' && !Array.isArray(v) ? v[row.value] : undefined;
          return cell ? labelOf(q, cell) : '';
        },
      }));
    }
    const main: TableColumn = {
      key: q.id,
      head: q.short,
      wrap: q.kind !== 'single' || q.style === 'list',
      get: (r) => formatResponseAnswer(q, r.answers, t('Dřívější výběr bez pořadí', 'Earlier pick without order')),
    };
    if (q.kind !== 'rank' || !q.check) return [main];
    const id = q.check.id;
    return [main, { key: id, head: q.check.short, wrap: false, get: (r) => (r.answers[id] === 'ano' ? t('Ano', 'Yes') : r.answers[id] === 'ne' ? t('Ne', 'No') : '') }];
  });
}

const contactHref = (c: string) => (c.includes('@') ? `mailto:${c}` : `tel:${c.replace(/[^\d+]/g, '')}`); // older rows may hold a phone

function FilterSelect({ name, label, value, options, t }: { name: string; label: string; value?: string; options: { value: string; label: string }[]; t: T }) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value || ''}>
        <option value="">{t('Vše', 'All')}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

function QuestionCard({ q, rows, lang }: { q: Question; rows: SurveyResponse[]; lang: Lang }) {
  const t = translator(lang);
  const lower = (x: string) => (lang === 'en' ? x : `${x.charAt(0).toLowerCase()}${x.slice(1)}`);
  const who = q.audience ? `${t('Ptali jsme se', 'Asked')}: ${lower(q.audience)}. ` : '';
  const n = (count: number) => `${count} ${t('odpovědí', count === 1 ? 'answer' : 'answers')}`;
  if (q.kind === 'matrix') {
    const data = countMatrix(rows, q);
    const columns: Column[] =
      q.style === 'shapes'
        ? q.columns.map((c) => ({ value: c.value, label: c.label, color: SHAPE_COLORS[c.value] ?? '#b9b8b2', dark: c.value === 'A' }))
        : q.columns.map((c, i) => ({ value: c.value, label: c.label, color: ORDINAL[i + (ORDINAL.length - q.columns.length)], dark: i >= 2 }));
    return (
      <div className={`${s.qCard} ${s.wide}`}>
        <h3 className={s.qTitle}>{q.title}</h3>
        <p className={s.qMeta}>{who}{n(data[0]?.answered ?? 0)}, {t('podíly v každém řádku dávají 100 %', 'each row adds up to 100%')}</p>
        <StackedRows rows={data} columns={columns} lang={lang} />
      </div>
    );
  }
  if (q.kind === 'rank') {
    const { counts, answered } = countRank(rows, q);
    const check = q.check;
    const checked = check ? rows.filter((r) => Array.isArray(r.answers[q.id]) && r.answers[check.id] === 'ano').length : 0;
    return (
      <div className={s.qCard}>
        <h3 className={s.qTitle}>{q.title}</h3>
        <p className={s.qMeta}>
          {who}
          {n(answered)},{' '}
          {t('seřazeno podle toho, kolik lidí dalo zdroj na 1. místo. Procenta z respondentů.', 'sorted by how many people ranked the item 1st. Percentages of respondents.')}
        </p>
        <RankList counts={counts} total={answered} lang={lang} />
        {check && (
          <p className={s.checkLine}>
            {check.label}: <b>{answered ? Math.round((checked / answered) * 100) : 0}{lang === 'en' ? '%' : ' %'}</b> ({checked} {t('z', 'of')} {answered})
          </p>
        )}
      </div>
    );
  }
  const { counts, answered } = countOptions(rows, q);
  const multi = q.kind === 'multi';
  const colors = q.id === 'pick' ? SHAPE_COLORS : undefined;
  return (
    <div className={s.qCard}>
      <h3 className={s.qTitle}>{q.title}</h3>
      <p className={s.qMeta}>
        {who}
        {n(answered)}
        {multi && q.ranked
          ? t(', podíl odpovědí na 1. místě; celé pořadí je v tabulce a CSV', ', share ranked 1st; the full order is in the table and the CSV')
          : multi
            ? t(
                `, mohli vybrat víc${q.max ? ` (nejvýš ${q.max})` : ''}: procenta z respondentů, nesčítají se do 100 %`,
                `, more than one allowed${q.max ? ` (up to ${q.max})` : ''}: percentages of respondents, they do not add up to 100%`,
              )
            : ''}
      </p>
      <BarList counts={counts} total={answered} colors={colors} lang={lang} />
    </div>
  );
}

export default function Dashboard({
  def,
  all,
  filters,
  siteUrl,
  lang = 'cs',
}: {
  def: SurveyDef;
  all: SurveyResponse[] | null;
  filters: SurveyFilters;
  siteUrl: string;
  lang?: Lang;
}) {
  const t = translator(lang);
  const when = adminDates(lang).stamp;
  const version = SURVEY_VERSIONS.find((v) => v.def.slug === def.slug) ?? SURVEY_VERSIONS[0];
  const base = adminHref(version.key);
  const q = (id: string) => def.questions.find((x) => x.id === id);
  const head = (
    <header className="adm-head">
      <h1>{def.adminTitle}</h1>
      <div className="adm-head-meta">
        <span className="adm-status adm-status-live">{t('Sbírá odpovědi', 'Collecting answers')}</span>
        <span>{def.name}</span>
      </div>
      <p className="muted">
        {t(
          `Odpovědi z ${def.path}. Každý influencer nebo médium může dostat vlastní odkaz, třeba`,
          `Answers from ${def.path}. Each influencer or media outlet can get their own link, for example`,
        )}{' '}
        <code>{siteUrl.replace(/^https?:\/\//, '')}{def.path}?src={t('jmeno', 'name')}</code>.{' '}
        {t('Zdroj se pak ukáže v přehledu i v exportu.', 'The source then shows in the overview and in the export.')}
        {lang === 'en' && ' The survey itself stays in Czech; questions and options are translated here only.'}
      </p>
      <div className="adm-head-links">
        <Link className="btn btn-ghost btn-small" href={def.path} target="_blank">{t('Veřejná stránka', 'Public page')} ↗</Link>
        <a className="btn btn-ghost btn-small" href={`/api/admin/export?typ=${version.exportType}`}>{t('Export odpovědí (CSV)', 'Export answers (CSV)')}</a>
      </div>
    </header>
  );

  if (all === null) {
    return (
      <div className={s.wrap}>
        {head}
        <div className={s.setup}>
          <strong>{t('Tabulka pro odpovědi v databázi ještě není.', 'The answers table is not in the database yet.')}</strong>
          <p className="small" style={{ margin: '8px 0' }}>
            {t('Spusť jednou SQL ze souboru', 'Run the SQL from')} <code>supabase/dotaznik.sql</code>{' '}
            {t('a pak se sem odpovědi začnou ukládat.', 'once, then answers will start being saved here.')}
          </p>
          <pre>{t('-- Supabase → SQL Editor → vložit obsah souboru supabase/dotaznik.sql → Run', '-- Supabase → SQL Editor → paste the contents of supabase/dotaznik.sql → Run')}</pre>
        </div>
      </div>
    );
  }

  const rows = applyFilters(all, filters);
  const filtered = Object.values(filters).some(Boolean);
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const last24 = rows.filter((r) => new Date(r.created_at).getTime() >= dayAgo).length;
  const meeting = rows.filter((r) => r.wants_meeting && r.email);
  const emailOnly = rows.filter((r) => !r.wants_meeting && r.email);
  // Phone-or-e-mail surveys keep the meeting contact in open_answers (the email column is the newsletter there)
  // and list everyone who left one, with their answer to the meeting question.
  const meetContact = (r: SurveyResponse) => (def.meeting?.contactInOpenAnswers ? r.open_answers?.meet_contact : r.email) || '';
  const contacts = def.meeting?.contactInOpenAnswers ? rows.filter((r) => r.open_answers?.meet_contact) : meeting;
  const maybeCount = def.meeting?.contactInOpenAnswers ? contacts.filter((r) => !r.wants_meeting).length : emailOnly.length;
  const meetingCount = def.meeting?.contactInOpenAnswers ? contacts.filter((r) => r.wants_meeting).length : meeting.length;
  const newsletterCount = rows.filter((r) => r.contact_consent && r.email).length;
  const mobile = rows.filter((r) => r.device === 'mobil').length;
  const med = median(rows.map((r) => r.duration_s).filter((d): d is number => typeof d === 'number'));
  const sources = countSources(all, lang);
  const opt = (id: string) => {
    const x = q(id);
    return !x || x.kind === 'matrix' ? [] : x.options.map((o) => ({ value: o.value, label: o.label }));
  };
  const meta = (r: SurveyResponse) => {
    const phone = q('phone');
    const age = q('age');
    return [
      phone && r.answers.phone ? formatAnswer(phone, r.answers.phone) : '',
      age && r.answers.age ? formatAnswer(age, r.answers.age) : '',
      when(r.created_at),
    ]
      .filter(Boolean)
      .join(', ');
  };
  const columns = tableColumns([...def.questions, ...(def.archivedQuestions ?? [])], t);
  const yes = <span className={s.yes}>{t('Ano', 'Yes')}</span>;
  const sectionIds = Object.keys(def.sections);

  return (
    <div className={s.wrap}>
      {head}

      <div className={s.kpis}>
        <div className={s.kpi}>
          <div className={s.kpiValue}>{rows.length}</div>
          <div className={s.kpiLabel}>{filtered ? t(`odpovědí ve výběru (z ${all.length})`, `answers in the selection (of ${all.length})`) : t('odpovědí celkem', 'answers in total')}</div>
        </div>
        <div className={s.kpi}>
          <div className={s.kpiValue}>{last24}</div>
          <div className={s.kpiLabel}>{t('za posledních 24 hodin', 'in the last 24 hours')}</div>
        </div>
        {def.meeting ? (
          <>
            <div className={s.kpi}>
              <div className={s.kpiValue}>{meetingCount}</div>
              <div className={s.kpiLabel}>{t('chce pozvat na setkání', 'want an invitation to meet')}</div>
            </div>
            <div className={s.kpi}>
              <div className={s.kpiValue}>{maybeCount}</div>
              <div className={s.kpiLabel}>{def.meeting.maybeLabel}</div>
            </div>
          </>
        ) : (
          <div className={s.kpi}>
            <div className={s.kpiValue}>{rows.length ? `${Math.round((mobile / rows.length) * 100)}${lang === 'en' ? '%' : ' %'}` : '-'}</div>
            <div className={s.kpiLabel}>{t('vyplnilo na mobilu', 'filled in on a phone')}</div>
          </div>
        )}
        <div className={s.kpi}>
          <div className={s.kpiValue}>{med === null ? '-' : `${Math.floor(med / 60)}:${String(med % 60).padStart(2, '0')}`}</div>
          <div className={s.kpiLabel}>{t('medián doby vyplnění (min:s)', 'median time to complete (min:s)')}</div>
        </div>
        {def.newsletter && (
          <div className={s.kpi}>
            <div className={s.kpiValue}>{newsletterCount}</div>
            <div className={s.kpiLabel}>{t('chce dostávat novinky OPPO', 'want OPPO news')}</div>
          </div>
        )}
      </div>

      <form className={s.filters} method="get">
        {version.key && <input type="hidden" name="verze" value={version.key} />}
        <FilterSelect name="src" label={t('Zdroj', 'Source')} value={filters.src} options={sources.map((x) => ({ value: x.value, label: x.label }))} t={t} />
        {def.filters.map((id) => (
          <FilterSelect key={id} name={id} label={q(id)?.short ?? id} value={filters[id]} options={opt(id)} t={t} />
        ))}
        <FilterSelect
          name="device"
          label={t('Zařízení', 'Device')}
          value={filters.device}
          options={[{ value: 'mobil', label: t('Mobil', 'Phone') }, { value: 'pocitac', label: t('Počítač', 'Computer') }]}
          t={t}
        />
        {def.meeting && (
          <FilterSelect
            name="meet"
            label={t('Setkání', 'Meeting')}
            value={filters.meet}
            options={[{ value: 'ano', label: t('Chce pozvat', 'Wants an invitation') }, { value: 'ne', label: t('Nechce', 'Does not') }]}
            t={t}
          />
        )}
        <button className="btn btn-black btn-small" type="submit">{t('Filtrovat', 'Filter')}</button>
        {filtered && <Link className={s.filterNote} href={base}>{t('Zrušit filtry', 'Clear filters')}</Link>}
      </form>

      {all.length === 0 ? (
        <p className="muted">{t('Zatím tu nejsou žádné odpovědi. Jakmile někdo odpoví, objeví se tady.', 'No answers yet. They will show up here as soon as someone answers.')}</p>
      ) : (
        <>
          <section className={s.section}>
            <h2 className={s.sectionTitle}>{t('Odkud lidé přišli', 'Where people came from')}</h2>
            <div className={s.grid}>
              <div className={s.qCard}>
                <h3 className={s.qTitle}>{t('Zdroj odkazu', 'Link source')}</h3>
                <p className={s.qMeta}>{t('Všechny odpovědi, bez filtru', 'All answers, unfiltered')}</p>
                <BarList counts={sources.slice(0, 12)} total={all.length} lang={lang} />
              </div>
            </div>
          </section>

          {sectionIds.map((sec) => (
            <section key={sec} className={s.section}>
              <h2 className={s.sectionTitle}>{def.sections[sec]}</h2>
              <div className={s.grid}>
                {def.questions.filter((x) => x.section === sec).map((x) => (
                  <QuestionCard key={x.id} q={x} rows={rows} lang={lang} />
                ))}
              </div>
            </section>
          ))}

          {def.open.length > 0 && (
            <section className={s.section}>
              <h2 className={s.sectionTitle}>{t('Volné odpovědi', 'Open answers')}</h2>
              {lang === 'en' && <p className="muted small">{"Respondents' own words, kept in Czech."}</p>}
              <div className={s.grid}>
                {def.open.map((o) => {
                  const list = rows.filter((r) => r.open_answers?.[o.id]);
                  return (
                    <div key={o.id} className={s.qCard}>
                      <h3 className={s.qTitle}>{o.label}</h3>
                      <p className={s.qMeta}>{list.length} {t('odpovědí, nejnovější nahoře', 'answers, newest first')}</p>
                      <div className={s.quotes}>
                        {list.length === 0 && <p className="muted small">{t('Zatím nic.', 'Nothing yet.')}</p>}
                        {list.slice(0, 200).map((r) => (
                          <p key={r.id} className={s.quote}>
                            {r.open_answers[o.id]}
                            <span className={s.quoteMeta}>{meta(r)}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {def.meeting && (
            <section className={s.section}>
              <h2 className={s.sectionTitle}>
                {def.meeting.contactInOpenAnswers
                  ? t(`Nechali e-mail kvůli setkání (${contacts.length})`, `Left an e-mail for the meeting (${contacts.length})`)
                  : t(`Chtějí pozvat na osobní setkání (${contacts.length})`, `Want an invitation to meet in person (${contacts.length})`)}
              </h2>
              <p className="muted small">
                {def.meeting.contactInOpenAnswers
                  ? t(
                      'Lidé, kteří chtějí na setkání nebo odpověděli „možná“, nechali e-mail a dali souhlas. Podle odpovědí si vyberte, koho pozvete.',
                      'People who want to meet or answered "maybe" left an e-mail and gave consent. Use their answers to choose whom to invite.',
                    )
                  : t(
                      'Lidé, kteří chtějí na setkání a dali souhlas s kontaktováním. Podle odpovědí si vyberte, koho pozvete.',
                      'People who want to meet and agreed to be contacted. Use their answers to choose whom to invite.',
                    )}
              </p>
              {contacts.length === 0 ? (
                <p className="muted">{t('Zatím nikdo.', 'Nobody yet.')}</p>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th>E-mail</th>
                        {def.meeting.contactInOpenAnswers && <th>{t('Setkání', 'Meeting')}</th>}
                        <th>{t('Odesláno', 'Submitted')}</th>
                        {def.meeting.cols.map((id) => <th key={id}>{q(id)?.short ?? id}</th>)}
                        <th>{t('Zdroj', 'Source')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contacts.map((r) => (
                        <tr key={r.id}>
                          <td><a href={contactHref(meetContact(r))}>{meetContact(r)}</a></td>
                          {def.meeting!.contactInOpenAnswers && <td>{r.wants_meeting ? yes : t('Možná', 'Maybe')}</td>}
                          <td>{when(r.created_at)}</td>
                          {def.meeting!.cols.map((id) => {
                            const x = q(id);
                            return (
                              <td key={id} className={x && x.kind !== 'single' ? s.wrapCell : undefined}>
                                {x ? formatAnswer(x, r.answers[id]) : ''}
                              </td>
                            );
                          })}
                          <td>{sourceLabel(r.src, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!def.meeting.contactInOpenAnswers && emailOnly.length > 0 && (
                <p className="small muted">
                  {t(
                    `Dalších ${emailOnly.length} lidí nechalo e-mail jen pro případné vyzkoušení. Najdete je v exportu CSV.`,
                    `Another ${emailOnly.length} people left an e-mail only to try it out. They are in the CSV export.`,
                  )}
                </p>
              )}
            </section>
          )}

          <section className={s.section}>
            <h2 className={s.sectionTitle}>{t('Tabulka odpovědí', 'Answers table')}</h2>
            <p className="muted small">
              {rows.length > TABLE_LIMIT ? t(`Posledních ${TABLE_LIMIT} odpovědí z ${rows.length}. `, `Latest ${TABLE_LIMIT} answers of ${rows.length}. `) : ''}
              {t(
                'Všechny odpovědi jsou v exportu CSV, který otevřete v Google Sheets (Soubor, Importovat) nebo v Excelu.',
                'All answers are in the CSV export, which opens in Google Sheets (File, Import) or Excel.',
              )}
            </p>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead>
                  <tr>
                    <th>{t('Odesláno', 'Submitted')}</th>
                    <th>{t('Zdroj', 'Source')}</th>
                    <th>{t('Zařízení', 'Device')}</th>
                    {columns.map((c) => <th key={c.key}>{c.head}</th>)}
                    {def.meeting && <th>{t('Setkání', 'Meeting')}</th>}
                    {def.meeting?.contactInOpenAnswers && <th>{t('E-mail na setkání', 'Meeting e-mail')}</th>}
                    {def.newsletter && (
                      <>
                        <th>{t('E-mail pro novinky', 'Newsletter e-mail')}</th>
                        <th>{t('Souhlas s novinkami', 'Newsletter consent')}</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, TABLE_LIMIT).map((r) => (
                    <tr key={r.id}>
                      <td>{when(r.created_at)}</td>
                      <td>{sourceLabel(r.src, lang)}</td>
                      <td>{r.device === 'mobil' ? t('Mobil', 'Phone') : r.device === 'pocitac' ? t('Počítač', 'Computer') : ''}</td>
                      {columns.map((c) => (
                        <td key={c.key} className={c.wrap ? s.wrapCell : undefined}>{c.get(r)}</td>
                      ))}
                      {def.meeting && <td>{r.wants_meeting ? yes : r.wants_meeting === false ? t('Ne', 'No') : ''}</td>}
                      {def.meeting?.contactInOpenAnswers && <td>{r.open_answers?.meet_contact ?? ''}</td>}
                      {def.newsletter && (
                        <>
                          <td>{r.contact_consent ? r.email : ''}</td>
                          <td>{r.contact_consent ? t('Ano', 'Yes') : t('Ne', 'No')}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
