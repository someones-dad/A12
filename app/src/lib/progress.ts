import "server-only";
import { TALK_FILES, type TalkFile, type Topic } from "./content";
import { getProgress, type ProgressRow } from "./db";

export const steps = ["explain", "quiz", "lab", "defense"] as const;
export type StepId = (typeof steps)[number];

export type TopicProgress = {
  rows: Map<string, ProgressRow>;
  /** 話を聞いた相手(教材ごとの番号) */
  heard: Record<TalkFile, Set<number>>;
  /** 倒したモンスター(問題の id) */
  kills: Set<string>;
  /** RPG化より前のクイズの最高点(0〜1)。記録がなければ 0 */
  legacyQuiz: number;
  done: Record<StepId, boolean>;
  doneCount: number;
  /** 裏ステージのフラグをすべて取ったか(裏ステージがないテーマは false) */
  uraDone: boolean;
};

/** lord は魔王の問題の id(魔王のいるテーマのとき) */
export function topicProgress(topic: Topic, lord?: string): TopicProgress {
  const rows = getProgress(topic.slug);
  const legacyQuiz = rows.get("quiz")?.score ?? 0;
  const heard = {} as Record<TalkFile, Set<number>>;
  for (const f of TALK_FILES) {
    // 以前「読み終わった」を記録した解説は、全員から聞いたことにする
    const all = f === "explain" && rows.has("explain");
    heard[f] = new Set(topic.talks[f].flatMap((_, i) => (all || rows.has(`talk:${f}:${i}`) ? [i] : [])));
  }
  // 以前クイズで満点だったテーマは全部倒したことにする。ただし魔王だけは、戦って倒す
  const kills = new Set(topic.questionIds.filter((id) => (legacyQuiz === 1 && id !== lord) || rows.has(`kill:${id}`)));
  const done: Record<StepId, boolean> = {
    explain: heard.explain.size === topic.talks.explain.length,
    quiz: Math.max(legacyQuiz, kills.size / topic.questionIds.length) >= topic.quizPassScore,
    lab: topic.flags.every((f) => rows.has(`flag:${f.id}`)),
    defense: rows.has("defense"),
  };
  const uraDone = !!topic.ura && topic.ura.flags.every((f) => rows.has(`ura:flag:${f.id}`));
  return { rows, heard, kills, legacyQuiz, done, doneCount: Object.values(done).filter(Boolean).length, uraDone };
}
