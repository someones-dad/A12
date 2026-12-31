export type TopicInfo = {
  slug: string;
  number: number;
  title: string;
  skill: string;
  recommendedLevel: number;
  labUrl: string;
  /** 話の見出し(町=explain / 城=defense / 魔王の城=lab) */
  explain: string[];
  defense: string[];
  lab: string[];
  /** 裏ステージの話の数(封印がとけるまで見出しも見せない) */
  uraTalks: number;
  questionIds: string[];
  flags: { id: string; label: string }[];
  ura?: { title: string; requiredLevel: number; flags: string[] };
};

export type TopicState = {
  /** talk:<教材>:<番号> / kill:<問題id> / flag:<id> / ura:flag:<id> / defense */
  items: string[];
  cleared: boolean;
  done: { explain: boolean; quiz: boolean; lab: boolean; defense: boolean };
  stars: number;
  ura: "none" | "lord" | "sealed" | "locked" | "open" | "cleared";
  xp: number;
};

export type GameState = {
  xp: number;
  level: number;
  title: string;
  levelFloorXp: number;
  nextLevelXp: number | null;
  stats: { atk: number; def: number; int: number };
  topics: Record<string, TopicState>;
};
