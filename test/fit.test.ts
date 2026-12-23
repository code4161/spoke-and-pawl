import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFit } from '../src/domain/fit.ts';
import type { Rule } from '../src/domain/fit.ts';

const cassette: Rule[] = [{ property: 'speeds', oneOf: [11] }, { property: 'freehub', oneOf: ['HG 11-speed road'] }];

test('a part fits when every rule holds', () => {
  assert.equal(checkFit(cassette, { speeds: 11, freehub: 'HG 11-speed road' }).verdict, 'fits');
});
test('a missing measurement is unknown and says how to measure it', () => {
  const result = checkFit(cassette, { speeds: 11 });
  assert.equal(result.verdict, 'unknown');
  assert.equal(result.measureNext.length, 1);
});
test('one failed rule settles it even with another unknown', () => {
  const result = checkFit(cassette, { speeds: 10 });
  assert.equal(result.verdict, 'does_not_fit');
  assert.deepEqual(result.measureNext, []);
  assert.deepEqual(result.checks.map((check) => check.property), ['speeds'], 'an open check is no reason to measure');
});
test('a part with no rules never claims to fit', () => assert.equal(checkFit([], { speeds: 11 }).verdict, 'unknown'));
test('a number sent as text does not pass a size rule', () => {
  assert.equal(checkFit([{ property: 'maxTyreMm', atLeast: 32 }], { maxTyreMm: '40' }).verdict, 'does_not_fit');
});
