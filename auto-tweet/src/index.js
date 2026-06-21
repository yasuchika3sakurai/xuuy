import cron from 'node-cron';
import { config, validateConfig } from './config.js';
import { generateTweet } from './generator.js';
import { postTweet } from './twitter.js';
import { appendHistory, recentTexts } from './history.js';

const args = process.argv.slice(2);
const RUN_ONCE = args.includes('--once');
// --dry-run はコマンドラインからも上書きできる
if (args.includes('--dry-run')) config.dryRun = true;

function log(...parts) {
  console.log(`[${new Date().toISOString()}]`, ...parts);
}

/**
 * 1回分のジョブ: ツイートを考える → 投稿する → 履歴に保存する。
 */
async function runOnce() {
  try {
    const avoid = await recentTexts();
    log('ツイートを生成中…');
    const text = await generateTweet({ avoid });
    log(`生成結果 (${text.length}字): ${text}`);

    const result = await postTweet(text);

    if (result.dryRun) {
      log('🧪 DRY RUN: 実際には投稿していません。');
    } else {
      log(`✅ 投稿しました: https://x.com/i/web/status/${result.id}`);
    }

    await appendHistory({ text, tweetId: result.id, dryRun: result.dryRun });
  } catch (err) {
    log('❌ エラー:', err.message);
    if (RUN_ONCE) process.exitCode = 1;
  }
}

async function main() {
  // 投稿する場合のみ X 認証を必須にする
  validateConfig({ requireX: !config.dryRun });

  if (config.dryRun) {
    log('⚙️  DRY RUN モードで起動しました（投稿は行いません）。');
  }

  if (RUN_ONCE) {
    await runOnce();
    return;
  }

  if (!cron.validate(config.schedule.cron)) {
    throw new Error(`不正な cron 式です: ${config.schedule.cron}`);
  }

  log(
    `🕒 スケジューラを起動しました。cron="${config.schedule.cron}" tz=${config.schedule.timezone}`,
  );
  log('   Ctrl+C で停止します。');

  cron.schedule(config.schedule.cron, runOnce, {
    timezone: config.schedule.timezone,
  });
}

main().catch((err) => {
  log('💥 起動に失敗しました:', err.message);
  process.exit(1);
});
