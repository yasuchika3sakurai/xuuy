import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTweet } from '../src/generator.js';

test('前後のダブルクオートを除去する', () => {
  assert.equal(sanitizeTweet('"こんにちは"'), 'こんにちは');
});

test('前後の鉤括弧を除去する', () => {
  assert.equal(sanitizeTweet('「おはよう」'), 'おはよう');
});

test('前後の空白をトリムする', () => {
  assert.equal(sanitizeTweet('  テスト  '), 'テスト');
});

test('280文字を超える場合は切り詰める', () => {
  const long = 'あ'.repeat(300);
  const result = sanitizeTweet(long);
  assert.ok(result.length <= 280);
  assert.ok(result.endsWith('…'));
});

test('空文字列はエラーになる', () => {
  assert.throws(() => sanitizeTweet('   '), /空/);
});
