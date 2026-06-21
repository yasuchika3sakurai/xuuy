import Anthropic from '@anthropic-ai/sdk';
import { config } from './config.js';

const TWEET_LIMIT = 280;

/**
 * Claude API を使ってツイートのネタを「考えて」文面を生成する。
 *
 * @param {object} opts
 * @param {string[]} opts.avoid 直近に投稿した文面（重複回避のため）
 * @returns {Promise<string>} 投稿するツイート本文
 */
export async function generateTweet({ avoid = [] } = {}) {
  const client = new Anthropic({ apiKey: config.anthropic.apiKey });

  // 今回のテーマをランダムに選ぶ
  const topics = config.content.topics;
  const topic =
    topics.length > 0
      ? topics[Math.floor(Math.random() * topics.length)]
      : '自由なテーマ';

  const avoidBlock =
    avoid.length > 0
      ? `\n\n# 直近の投稿（内容・言い回しが被らないようにする）\n${avoid
          .map((t) => `- ${t}`)
          .join('\n')}`
      : '';

  const system = `あなたはX(旧Twitter)アカウントの中の人です。以下の人格・方針でツイートを考えて投稿します。

# アカウントの人格・方針
${config.content.persona}

# ルール
- 必ず1つだけツイート本文を出力する（前置き・解説・引用符・ハッシュタグの説明は不要）
- ${TWEET_LIMIT}文字以内（日本語は1文字としてカウント）
- 自然で読みやすく、思わず反応したくなる内容にする
- ハッシュタグは付けても0〜2個まで
- 誇張した断定や誤情報、誰かを傷つける表現は避ける
- 出力はツイート本文のテキストのみ`;

  const user = `今回のテーマは「${topic}」です。このテーマで投稿するツイートを1つ考えてください。${avoidBlock}`;

  const response = await client.messages.create({
    model: config.anthropic.model,
    max_tokens: 400,
    system,
    messages: [{ role: 'user', content: user }],
  });

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();

  return sanitizeTweet(text);
}

/**
 * 生成結果をツイート可能な形に整える。
 * 余計な引用符の除去と文字数の安全確認を行う。
 */
export function sanitizeTweet(raw) {
  let text = raw.trim();

  // モデルが前後にクオートを付けてくる場合を除去
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('「') && text.endsWith('」'))
  ) {
    text = text.slice(1, -1).trim();
  }

  if (text.length === 0) {
    throw new Error('生成されたツイートが空でした。');
  }

  if (text.length > TWEET_LIMIT) {
    // 念のため文字数を超えた場合は末尾を切り詰める
    text = text.slice(0, TWEET_LIMIT - 1).trimEnd() + '…';
  }

  return text;
}
