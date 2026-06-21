import 'dotenv/config';

/**
 * 環境変数を読み込み、検証済みの設定オブジェクトを返す。
 */
function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function list(value, fallback = []) {
  if (!value) return fallback;
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  x: {
    apiKey: process.env.X_API_KEY,
    apiSecret: process.env.X_API_SECRET,
    accessToken: process.env.X_ACCESS_TOKEN,
    accessSecret: process.env.X_ACCESS_SECRET,
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001',
  },
  schedule: {
    cron: process.env.TWEET_CRON || '0 9,12,19 * * *',
    timezone: process.env.TZ || 'Asia/Tokyo',
  },
  content: {
    persona:
      process.env.TWEET_PERSONA ||
      '日本語でゆるく前向きな雑感や豆知識をつぶやくアカウント。絵文字は控えめ。',
    topics: list(process.env.TWEET_TOPICS, [
      '日常の気づき',
      'テクノロジー',
      '生産性',
      '健康習慣',
    ]),
  },
  dryRun: bool(process.env.DRY_RUN, false),
};

/**
 * 起動に必要な認証情報が揃っているか検証する。
 * dryRun 中は X の認証は不要。
 */
export function validateConfig({ requireX }) {
  const missing = [];

  if (!config.anthropic.apiKey) missing.push('ANTHROPIC_API_KEY');

  if (requireX) {
    if (!config.x.apiKey) missing.push('X_API_KEY');
    if (!config.x.apiSecret) missing.push('X_API_SECRET');
    if (!config.x.accessToken) missing.push('X_ACCESS_TOKEN');
    if (!config.x.accessSecret) missing.push('X_ACCESS_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `必要な環境変数が設定されていません: ${missing.join(', ')}\n` +
        '.env.example をコピーして .env を作成してください。',
    );
  }
}
