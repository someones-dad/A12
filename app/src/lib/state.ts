import "server-only";
import type { GameState, TopicInfo } from "@/game/types";
import { listTopics } from "./content";
import { getPlayer, type Player } from "./rpg";

/** ブラウザに渡すテーマの情報。問題文・正解・フラグのハッシュは含めない */
export async function getTopicInfos(): Promise<TopicInfo[]> {
  return (await listTopics()).map((t) => ({
    slug: t.slug,
    number: t.number,
    title: t.title,
    skill: t.skill,
    recommendedLevel: t.recommendedLevel,
    labUrl: t.lab.url,
    explain: t.talks.explain,
    defense: t.talks.defense,
    lab: t.talks.lab,
    uraTalks: t.talks.ura.length,
    questionIds: t.questionIds,
    flags: t.flags.map(({ id, label }) => ({ id, label })),
    ura: t.ura && {
      title: t.ura.title,
      requiredLevel: t.ura.requiredLevel,
      flags: t.ura.flags.map(({ id }) => id),
    },
  }));
}

export function toGameState(p: Player): GameState {
  return {
    xp: p.xp,
    level: p.level,
    title: p.title,
    levelFloorXp: p.levelFloorXp,
    nextLevelXp: p.nextLevelXp,
    stats: p.stats,
    topics: Object.fromEntries(
      p.topics.map((t) => [
        t.topic.slug,
        {
          items: [
            ...Object.entries(t.progress.heard).flatMap(([f, set]) => [...set].map((i) => `talk:${f}:${i}`)),
            ...[...t.progress.kills].map((id) => `kill:${id}`),
            ...[...t.progress.rows.keys()].filter((k) => /^(ura:)?flag:|^defense$/.test(k)),
          ],
          cleared: t.cleared,
          done: t.progress.done,
          stars: t.stars,
          ura: t.ura,
          xp: t.xp,
        },
      ]),
    ),
  };
}

export async function getGameState(): Promise<GameState> {
  return toGameState(await getPlayer());
}
