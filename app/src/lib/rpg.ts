import "server-only";
import { lordOf } from "@/game/lord";
import { listTopics, type Topic } from "./content";
import { topicProgress, type TopicProgress } from "./progress";

/**
 * RPG 要素(経験値・レベル・称号・スキル)。
 * 経験値は保存せず、進捗テーブルから毎回計算する(進捗をリセットすれば経験値も戻る)。
 */

/** 獲得できる経験値 */
export const XP = {
  explain: 50, // 町の人の話(テーマの全員ぶん。ひとり聞くごとに人数で割って入る)
  quiz: 150, // フィールドのモンスター(テーマの全部ぶん。1匹ごとに数で割って入る)
  defenseTalk: 50, // 城の人の話(defense の 150 のうち、聞いただけで入るぶん)
  flag: 100,
  defense: 150,
  topicClear: 100, // 本編(4ステップ)をすべて終えたボーナス
  uraFlag: 200,
  uraClear: 200, // 裏ステージをすべて終えたボーナス
} as const;

export const MAX_LEVEL = 20;

/** レベル L から L+1 に上がるのに必要な経験値 */
function xpForNext(level: number): number {
  return 150 + 75 * (level - 1);
}

/** レベル L に到達するのに必要な累計経験値 */
export function xpToReach(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpForNext(l);
  return total;
}

export function levelFromXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpToReach(level + 1)) level++;
  return level;
}

const TITLES: { from: number; title: string }[] = [
  { from: 1, title: "見習いハッカー" },
  { from: 3, title: "駆け出しペンテスター" },
  { from: 5, title: "脆弱性ハンター" },
  { from: 7, title: "セキュリティエンジニア" },
  { from: 9, title: "ペネトレーションテスター" },
  { from: 11, title: "レッドチームのエース" },
  { from: 13, title: "ホワイトハッカー" },
  { from: 16, title: "伝説のホワイトハッカー" },
];

export function titleForLevel(level: number): string {
  return TITLES.filter((t) => level >= t.from).at(-1)!.title;
}

export type UraState = "none" | "lord" | "sealed" | "locked" | "open" | "cleared";

export type TopicRpg = {
  topic: Topic;
  progress: TopicProgress;
  xp: number;
  cleared: boolean;
  /** スキルの熟練度(★0〜5): 解説・クイズ・ラボ・防御で各★1、裏ステージで★1 */
  stars: number;
  /**
   * 裏ステージの状態
   * none: 用意されていない / lord: 魔王を倒していない / sealed: 本編が未クリア / locked: レベル不足 / open: 挑戦できる / cleared: クリア済み
   */
  ura: UraState;
};

export type Player = {
  xp: number;
  level: number;
  title: string;
  /** 今のレベルに到達した時点の累計経験値と、次のレベルに必要な累計経験値 */
  levelFloorXp: number;
  nextLevelXp: number | null;
  stats: { atk: number; def: number; int: number };
  topics: TopicRpg[];
};

function ratio(n: number, total: number): number {
  return total ? n / total : 0;
}

function topicXp(topic: Topic, p: TopicProgress): number {
  let xp = Math.round(XP.explain * ratio(p.heard.explain.size, topic.talks.explain.length));
  // RPG化より前のクイズの記録(合格100・満点+50)があれば、減らないように高いほうを使う
  const legacy = p.legacyQuiz >= topic.quizPassScore ? (p.legacyQuiz === 1 ? 150 : 100) : 0;
  xp += Math.max(legacy, Math.round(XP.quiz * ratio(p.kills.size, topic.questionIds.length)));
  xp += topic.flags.filter((f) => p.rows.has(`flag:${f.id}`)).length * XP.flag;
  xp += p.done.defense ? XP.defense : Math.round(XP.defenseTalk * ratio(p.heard.defense.size, topic.talks.defense.length));
  if (p.doneCount === 4) xp += XP.topicClear;
  if (topic.ura) {
    xp += topic.ura.flags.filter((f) => p.rows.has(`ura:flag:${f.id}`)).length * XP.uraFlag;
    if (p.uraDone) xp += XP.uraClear;
  }
  return xp;
}

export async function getPlayer(): Promise<Player> {
  const topics = await listTopics();
  const lord = lordOf(topics);
  const base = topics.map((topic) => {
    const progress = topicProgress(topic, topic.slug === lord.slug ? lord.question : undefined);
    return { topic, progress, xp: topicXp(topic, progress), cleared: progress.doneCount === 4 };
  });
  const lordDown = base.some((t) => t.topic.slug === lord.slug && t.progress.kills.has(lord.question));
  const xp = base.reduce((sum, t) => sum + t.xp, 0);
  const level = levelFromXp(xp);

  const stats = { atk: 0, def: 0, int: 0 };
  for (const { topic, progress: p } of base) {
    stats.int += (p.done.explain ? 10 : 0) + (p.done.quiz ? 10 : 0) + (p.kills.size === topic.questionIds.length ? 5 : 0);
    stats.atk += topic.flags.filter((f) => p.rows.has(`flag:${f.id}`)).length * 10;
    stats.atk += (topic.ura?.flags ?? []).filter((f) => p.rows.has(`ura:flag:${f.id}`)).length * 20;
    stats.def += p.done.defense ? 25 : 0;
  }

  return {
    xp,
    level,
    title: titleForLevel(level),
    levelFloorXp: xpToReach(level),
    nextLevelXp: level < MAX_LEVEL ? xpToReach(level + 1) : null,
    stats,
    topics: base.map((t) => {
      const ura = uraState(t.topic, t.progress, lordDown, t.cleared, level);
      return { ...t, ura, stars: t.progress.doneCount + (ura === "cleared" ? 1 : 0) };
    }),
  };
}

export function uraState(topic: Topic, p: TopicProgress, lordDown: boolean, cleared: boolean, level: number): UraState {
  if (!topic.ura) return "none";
  if (p.uraDone) return "cleared";
  if (!lordDown) return "lord";
  if (!cleared) return "sealed";
  if (level < topic.ura.requiredLevel) return "locked";
  return "open";
}

/** サーバーアクションが返す「獲得した報酬」。戦闘・会話のあとのメッセージに使う */
export type Reward = {
  xp: number;
  levelBefore: number;
  levelAfter: number;
  title: string;
  /** この操作で新たに挑戦できるようになった裏ステージ */
  unlocked: string[];
};

export function diffReward(before: Player, after: Player): Reward {
  const unlocked = after.topics
    .filter((t) => t.ura === "open" && before.topics.find((b) => b.topic.slug === t.topic.slug)?.ura !== "open")
    .map((t) => `${t.topic.title}: ${t.topic.ura!.title}`);
  return {
    xp: after.xp - before.xp,
    levelBefore: before.level,
    levelAfter: after.level,
    title: after.title,
    unlocked,
  };
}
