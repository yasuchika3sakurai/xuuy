import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const HISTORY_PATH = join(__dirname, '..', 'history.json');
const MAX_HISTORY = 200;

/**
 * 過去に投稿したツイートの履歴を読み込む。
 * 重複した内容を再投稿しないために使う。
 */
export async function loadHistory() {
  try {
    const raw = await readFile(HISTORY_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

/**
 * 履歴に新しいツイートを追加して保存する（最新 MAX_HISTORY 件まで保持）。
 */
export async function appendHistory(entry) {
  const history = await loadHistory();
  history.push({ ...entry, postedAt: new Date().toISOString() });
  const trimmed = history.slice(-MAX_HISTORY);
  await writeFile(HISTORY_PATH, JSON.stringify(trimmed, null, 2), 'utf8');
  return trimmed;
}

/**
 * 直近の投稿テキスト一覧を返す（生成プロンプトに渡して重複を避ける）。
 */
export async function recentTexts(limit = 15) {
  const history = await loadHistory();
  return history.slice(-limit).map((h) => h.text);
}
