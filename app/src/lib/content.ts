import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { splitSections, type Section } from "./sections";

/** リポジトリ直下の content/topics */
const TOPICS_DIR = path.join(process.cwd(), "..", "content", "topics");

export type FlagDef = { id: string; label: string; sha256: string };

export type Topic = {
  slug: string;
  number: number;
  title: string;
  summary: string;
  owasp?: string;
  lab: { url: string; service: string; dir: string };
  flags: FlagDef[];
  quizPassScore: number;
  /** RPG: 挑戦の目安になるレベル(本編はいつでも挑戦できる) */
  recommendedLevel: number;
  /** RPG: このテーマで身につくスキルの名前 */
  skill: string;
  /** 裏ステージ(より難しい追加課題)。魔王を倒す + 本編クリア + requiredLevel で解放される */
  ura?: UraStage;
  dir: string;
  /** 教材の話の見出し。町の人ひとりが、このうちのひとつを話す */
  talks: Record<TalkFile, string[]>;
  /** 問題の id。モンスター1匹が、このうちのひとつを出す */
  questionIds: string[];
};

/** 話のもとになる教材ファイル */
export const TALK_FILES = ["explain", "lab", "defense", "ura"] as const;
export type TalkFile = (typeof TALK_FILES)[number];

export type UraStage = {
  title: string;
  summary: string;
  requiredLevel: number;
  flags: FlagDef[];
};

export type QuizQuestion = {
  id: string;
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
};

/** クライアントに渡すクイズ(正解と解説は含めない) */
export type PublicQuizQuestion = Pick<QuizQuestion, "id" | "question" | "choices">;

async function loadTopic(dir: string): Promise<Topic> {
  const json = await readFile(path.join(TOPICS_DIR, dir, "topic.json"), "utf8");
  const base = { ...(JSON.parse(json) as Omit<Topic, "dir" | "talks" | "questionIds">), dir };
  const [explain, lab, defense, ura] = await Promise.all(
    TALK_FILES.map(async (f) => (f === "ura" && !base.ura ? [] : (await getSections(base, f)).map((s) => s.title))),
  );
  const questionIds = (await getQuiz(base)).map((q) => q.id);
  return { ...base, talks: { explain, lab, defense, ura }, questionIds };
}

let cache: Promise<Topic[]> | undefined;

export function listTopics(): Promise<Topic[]> {
  const load = async () => {
    const dirs = await readdir(TOPICS_DIR, { withFileTypes: true });
    const topics = await Promise.all(dirs.filter((d) => d.isDirectory()).map((d) => loadTopic(d.name)));
    return topics.sort((a, b) => a.number - b.number);
  };
  // 開発中は教材の書き換えがすぐ反映されるよう、毎回読み直す
  if (process.env.NODE_ENV !== "production") return load();
  return (cache ??= load());
}

export async function getTopic(slug: string): Promise<Topic | undefined> {
  return (await listTopics()).find((t) => t.slug === slug);
}

type InDir = Pick<Topic, "dir">;

export async function getSections(topic: InDir, name: TalkFile): Promise<Section[]> {
  return splitSections(await readFile(path.join(TOPICS_DIR, topic.dir, `${name}.mdx`), "utf8"));
}

export async function getQuiz(topic: InDir): Promise<QuizQuestion[]> {
  const json = await readFile(path.join(TOPICS_DIR, topic.dir, "quiz.json"), "utf8");
  return (JSON.parse(json) as { questions: QuizQuestion[] }).questions;
}
