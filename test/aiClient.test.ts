import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiOptions } from '../src/components/aiClient.ts';

test('a signed in customer is never answered by the free models', () => {
  assert.equal(aiOptions(true).freeAnswers, false);
  assert.equal(aiOptions(false).freeAnswers, true);
});
