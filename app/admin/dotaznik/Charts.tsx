// Server-rendered charts for /admin/dotaznik. Plain HTML bars: hover shows the exact numbers.
import type { Count, RankCount } from '@/lib/survey-data';
import { translator, type Lang } from '@/lib/admin-lang';
import s from './admin.module.css';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
/** "45 %" in Czech, "45%" in English. */
const per = (lang: Lang) => (lang === 'en' ? '%' : ' %');

/** One bar per option. Single choice: shares add up to 100 %. Multi choice: share of respondents. */
export function BarList({ counts, total, colors, lang = 'cs' }: { counts: Count[]; total: number; colors?: Record<string, string>; lang?: Lang }) {
  const t = translator(lang);
  const P = per(lang);
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <div className={s.bars}>
      {counts.map((c) => {
        const p = pct(c.count, total);
        return (
          <div key={c.value} className={s.barRow} title={`${c.label}: ${c.count} ${t('z', 'of')} ${total} (${p}${P})`}>
            <span className={s.barLabel}>{c.label}</span>
            <span className={s.barTrack}>
              <span
                className={s.bar}
                style={{ width: `${(c.count / max) * 100}%`, background: colors?.[c.value] }}
              />
            </span>
            <span className={s.barValue}>
              <b>{p}{P}</b> <span className={s.barCount}>{c.count}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Two shades of the single-series green: the dark part (ranked first) sits inside the light part (picked at all). */
const RANK_FIRST = '#2d683d';
const RANK_ANY = '#b3d4bc';

/** Ranking question: per item, the share who put it first and the share who picked it at all, both out of all who answered. */
export function RankList({ counts, total, lang = 'cs' }: { counts: RankCount[]; total: number; lang?: Lang }) {
  const t = translator(lang);
  const P = per(lang);
  const avgFmt = new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'cs-CZ', { maximumFractionDigits: 1 });
  return (
    <div>
      <div className={s.legend}>
        <span className={s.legendItem}>
          <span className={s.swatch} style={{ background: RANK_FIRST }} />
          {t('Na 1. místě', 'Ranked 1st')}
        </span>
        <span className={s.legendItem}>
          <span className={s.swatch} style={{ background: RANK_ANY }} />
          {t('Vybrali vůbec', 'Picked at all')}
        </span>
      </div>
      <div className={s.bars}>
        {counts.map((c) => {
          const first = pct(c.first, total);
          const any = pct(c.count, total);
          const avg = c.avgPos === null ? '-' : avgFmt.format(c.avgPos);
          return (
            <div
              key={c.value}
              className={`${s.barRow} ${s.rankRow}`}
              title={t(
                `${c.label}: na 1. místě ${c.first} z ${total} (${first} %), vybralo ${c.count} (${any} %), průměrné pořadí ${avg}`,
                `${c.label}: ranked 1st by ${c.first} of ${total} (${first}%), picked by ${c.count} (${any}%), average rank ${avg}`,
              )}
            >
              <span className={s.barLabel}>{c.label}</span>
              <span className={`${s.barTrack} ${s.rankTrack}`}>
                <span className={s.bar} style={{ width: `${any}%`, background: RANK_ANY }} />
                <span className={s.bar} style={{ width: `${first}%`, background: RANK_FIRST }} />
              </span>
              <span className={s.barValue}>
                <b>{first}{P}</b> <span className={s.barCount}>/ {any}{P}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type Column = { value: string; label: string; color: string; dark?: boolean };

/** One 100 % bar per row, segments in column order. */
export function StackedRows({
  rows,
  columns,
  lang = 'cs',
}: {
  rows: { value: string; label: string; counts: Count[]; answered: number }[];
  columns: Column[];
  lang?: Lang;
}) {
  const t = translator(lang);
  const P = per(lang);
  return (
    <div>
      <div className={s.legend}>
        {columns.map((c) => (
          <span key={c.value} className={s.legendItem}>
            <span className={s.swatch} style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
      <div className={s.stacks}>
        {rows.map((r) => (
          <div key={r.value} className={s.stackRow}>
            <span className={s.barLabel}>{r.label}</span>
            <span className={s.stack}>
              {r.counts.map((c) => {
                const col = columns.find((x) => x.value === c.value)!;
                const p = pct(c.count, r.answered);
                if (!c.count) return null;
                return (
                  <span
                    key={c.value}
                    className={s.segment}
                    style={{ flexGrow: c.count, background: col.color, color: col.dark ? '#fff' : '#111' }}
                    title={`${r.label}: ${c.label} ${p}${P} (${c.count} ${t('z', 'of')} ${r.answered})`}
                  >
                    {p >= 9 ? `${p}${P}` : ''}
                  </span>
                );
              })}
              {r.answered === 0 && <span className={s.empty}>{t('bez odpovědí', 'no answers')}</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Light-to-dark steps of one blue for ordered scales (price bands). Validated as an ordinal ramp. */
export const ORDINAL = ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'];
/** Fixed identity colours for the three shapes and "no difference" (categorical slots 1-4). */
export const SHAPE_COLORS: Record<string, string> = { A: '#2a78d6', B: '#eb6834', C: '#1baf7a', stejne: '#eda100', nevim: '#b9b8b2' };
