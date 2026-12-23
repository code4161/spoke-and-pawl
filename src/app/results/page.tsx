import { FOLLOW_DAYS, PLANNED, results } from '@/domain/measurement.ts';
import type { Comparison } from '@/domain/measurement.ts';
import { fill } from '@/i18n/locales.ts';
import type { Locale } from '@/i18n/locales.ts';
import type { Words } from '@/i18n/messages.ts';
import { language } from '@/i18n/server.ts';
import { runtime } from '@/server/runtime.ts';

function Outcome({ comparison, locale, words }: { comparison: Comparison; locale: Locale; words: Words }) {
  const { difference, low, high } = comparison;
  const points = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: 'exceptZero' });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const rows = [[words.withAssistant, comparison.assistant], [words.withoutAssistant, comparison.control]] as const;
  return (
    <>
      <table>
        <thead><tr><td /><th scope="col">{words.visitors}</th><th scope="col">{words.converted}</th><th scope="col">{words.rate}</th></tr></thead>
        <tbody>{rows.map(([name, arm]) => (
          <tr key={name}><th scope="row">{name}</th><td>{arm.visitors}</td><td>{arm.converted}</td>
            <td>{arm.visitors > 0 ? percent.format(arm.converted / arm.visitors) : null}</td></tr>))}</tbody>
      </table>
      <p><strong>{low !== null && low > 0 ? words.resultsBetter : high !== null && high < 0 ? words.resultsWorse : words.resultsUnclear}</strong></p>
      {difference === null || low === null || high === null ? null : <p>{fill(words.resultsDifference, {
        difference: points.format(difference * 100), low: points.format(low * 100), high: points.format(high * 100) })}</p>}
    </>
  );
}

export default async function Results() {
  const { locale, words } = await language();
  const { db, controlShare } = await runtime();
  const reading = await results(db);
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const number = new Intl.NumberFormat(locale);
  const counts = { seen: number.format(reading.seen), planned: number.format(PLANNED), days: FOLLOW_DAYS };
  return (
    <>
      <div className="title"><h1>{words.results}</h1><p>{words.resultsText}</p></div>
      <div className="groups">
        <div className="dots" aria-hidden="true">{Array.from({ length: 50 }, (_, i) => <i key={i} data-control={i < controlShare * 50 ? '' : undefined} />)}</div>
        <ul><li>{words.withAssistant}: {percent.format(1 - controlShare)}</li><li data-control="">{words.withoutAssistant}: {percent.format(controlShare)}</li></ul>
        <p>{fill(words.resultsRule, counts)}</p>
      </div>
      {reading.state === 'ready' ? <Outcome comparison={reading.comparison} locale={locale} words={words} />
        : <div className="progress"><progress max={PLANNED} value={reading.seen} aria-labelledby="seen" /><p id="seen"><strong>{fill(reading.state === 'waiting' ? words.resultsWaiting : words.resultsCollecting, counts)}</strong></p></div>}
      <p>{words.resultsPrivacy}</p>
    </>
  );
}
