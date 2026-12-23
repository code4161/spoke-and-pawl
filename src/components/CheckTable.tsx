import type { Check } from '@/domain/fit.ts';
import { fill } from '@/i18n/locales.ts';
import type { Words } from '@/i18n/messages.ts';

// One line for each rule of the part, as the shop's own check answered it.
export function CheckTable({ checks, words, atLeast }: { checks: Check[]; words: Words; atLeast: Record<string, number> }) {
  return (
    <table className="check">
      <thead><tr><td /><th scope="col">{words.needs}</th><th scope="col">{words.yourBike}</th></tr></thead>
      <tbody>{checks.map((check) => (
        <tr key={check.property} data-result={check.result}>
          <th scope="row">{words.labels[check.property]}</th>
          <td><bdi>{check.property in atLeast ? fill(words.orMore, { n: atLeast[check.property]! }) : check.wanted}</bdi></td>
          <td><strong><bdi>{check.found ?? '?'}</bdi></strong> <span>{words.chat[check.result === 'pass' ? 'fits' : check.result === 'fail' ? 'does_not_fit' : 'unknown']}</span></td>
        </tr>))}</tbody>
    </table>
  );
}
