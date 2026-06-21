import { TwitterApi } from 'twitter-api-v2';
import { config } from './config.js';

let cachedClient = null;

/**
 * OAuth 1.0a（ユーザーコンテキスト）の X API クライアントを返す。
 * 投稿には Read and Write 権限が必要。
 */
function getClient() {
  if (cachedClient) return cachedClient;
  cachedClient = new TwitterApi({
    appKey: config.x.apiKey,
    appSecret: config.x.apiSecret,
    accessToken: config.x.accessToken,
    accessSecret: config.x.accessSecret,
  });
  return cachedClient;
}

/**
 * ツイートを投稿する。dryRun が true の場合は投稿せずログのみ。
 *
 * @param {string} text 投稿本文
 * @returns {Promise<{id: string|null, text: string, dryRun: boolean}>}
 */
export async function postTweet(text) {
  if (config.dryRun) {
    return { id: null, text, dryRun: true };
  }

  const client = getClient();
  const { data } = await client.v2.tweet(text);
  return { id: data.id, text: data.text, dryRun: false };
}
