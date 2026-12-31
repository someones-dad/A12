"use server";

import { createHash } from "node:crypto";
import type { ReactNode } from "react";
import { Mdx } from "@/components/Mdx";
import type { GameState } from "@/game/types";
import { getQuiz, getSections, getTopic, TALK_FILES, type FlagDef, type TalkFile, type Topic } from "./content";
import { markDone, resetAllProgress, resetProgress } from "./db";
import { diffReward, getPlayer, type Reward } from "./rpg";
import { splitPages } from "./sections";
import { getGameState, toGameState } from "./state";

async function requireTopic(slug: string): Promise<Topic> {
  const topic = await getTopic(slug);
  if (!topic) throw new Error(`テーマが見つかりません: ${slug}`);
  return topic;
}

export type Update = { reward: Reward; state: GameState };

/** 進捗を記録し、獲得した経験値などと新しい状態を返す */
async function record(slug: string, item: string): Promise<Update> {
  const before = await getPlayer();
  markDone(slug, item);
  const after = await getPlayer();
  return { reward: diffReward(before, after), state: toGameState(after) };
}

async function uraOpen(slug: string): Promise<boolean> {
  const ura = (await getPlayer()).topics.find((t) => t.topic.slug === slug)?.ura;
  return ura === "open" || ura === "cleared";
}

function assertTalkFile(file: string): asserts file is TalkFile {
  if (!(TALK_FILES as readonly string[]).includes(file)) throw new Error("その話はありません");
}

export type Talk = { title: string; pages: ReactNode[] };

/** 町の人の話(教材の見出しひとつぶん)を、会話ウィンドウのページに分けて返す */
export async function getTalk(slug: string, file: string, index: number): Promise<Talk> {
  assertTalkFile(file);
  const topic = await requireTopic(slug);
  // 封印中の裏ステージの中身は見せない(サーバー側でも確かめる)
  if (file === "ura" && !(await uraOpen(slug))) throw new Error("裏ステージはまだ封印されています");
  const section = (await getSections(topic, file))[index];
  if (!section) throw new Error("その話はありません");
  return { title: section.title, pages: splitPages(section.body).map((source, i) => <Mdx key={i} source={source} />) };
}

export async function hearTalk(slug: string, file: string, index: number): Promise<Update> {
  assertTalkFile(file);
  const topic = await requireTopic(slug);
  if (!Number.isInteger(index) || !topic.talks[file][index]) throw new Error("その話はありません");
  return record(slug, `talk:${file}:${index}`);
}

export type Question = { question: string; choices: string[] };

/** モンスターが出す問題。正解と解説は渡さない */
export async function getQuestion(slug: string, id: string): Promise<Question> {
  const q = (await getQuiz(await requireTopic(slug))).find((x) => x.id === id);
  if (!q) throw new Error("その問題はありません");
  return { question: q.question, choices: q.choices };
}

export type AnswerResult = { correct: boolean; answer: number; explanation: string; update?: Update };

/** 採点はサーバー側で行う(答える前に正解をブラウザに渡さないため) */
export async function answerQuestion(slug: string, id: string, choice: number): Promise<AnswerResult> {
  const q = (await getQuiz(await requireTopic(slug))).find((x) => x.id === id);
  if (!q) throw new Error("その問題はありません");
  const correct = choice === q.answer;
  return {
    correct,
    answer: q.answer,
    explanation: q.explanation,
    update: correct ? await record(slug, `kill:${id}`) : undefined,
  };
}

export type FlagResult = { result: "ok" | "other" | "wrong"; message: string; update?: Update };

/** フラグの番人に、フラグ(演習ラボで取った文字列)をぶつける */
export async function submitFlag(slug: string, id: string, input: string, ura: boolean): Promise<FlagResult> {
  const topic = await requireTopic(slug);
  if (ura && !(await uraOpen(slug))) return { result: "wrong", message: "裏ステージはまだ封印されています。" };
  const flags: FlagDef[] = ura ? (topic.ura?.flags ?? []) : topic.flags;
  const hash = createHash("sha256").update(input.trim()).digest("hex");
  const hit = flags.find((f) => f.sha256 === hash);
  if (!hit) return { result: "wrong", message: "フラグが違います。A12{...} の形の文字列をそのまま貼り付けてください。" };
  if (hit.id !== id) return { result: "other", message: `それは「${hit.label}」のフラグだ。もう1体の番人に使おう。` };
  return {
    result: "ok",
    message: `正解!「${hit.label}」を${ura ? "突破" : "クリア"}しました。`,
    update: await record(slug, `${ura ? "ura:" : ""}flag:${hit.id}`),
  };
}

export async function completeDefense(slug: string): Promise<Update> {
  await requireTopic(slug);
  return record(slug, "defense");
}

export async function resetTopic(slug: string): Promise<GameState> {
  await requireTopic(slug);
  resetProgress(slug);
  return getGameState();
}

/** セーブデータ(全テーマの進捗)を完全に消す。レベルは 1 に戻る。 */
export async function resetAll(): Promise<GameState> {
  resetAllProgress();
  return getGameState();
}
