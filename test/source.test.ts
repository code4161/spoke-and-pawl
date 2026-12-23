import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file));

test('no database setting outlives its transaction', () => {
  for (const file of sources) {
    assert.doesNotMatch(readFileSync(`src/${file}`, 'utf8'), /\bset\s+(session|default_transaction)/i, file);
  }
});
test('build configuration holds no hidden code', () => {
  for (const file of readdirSync('.').filter((name) => /\.config\.(js|mjs|cjs|ts)$/.test(name))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /eval\(|new Function|fromCharCode|child_process|atob\(/, file);
    assert.ok(text.split('\n').every((line) => line.length <= 200), `${file} has a very long line`);
  }
});
