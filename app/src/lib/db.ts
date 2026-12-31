import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * 学習の進捗を保存する SQLite。個人学習用なのでユーザー管理はせず、
 * app/data/progress.db に1人分を保存する。
 */
const DATA_DIR = process.env.A12_DATA_DIR ?? path.join(process.cwd(), "data");

let db: DatabaseSync | undefined;

function getDb(): DatabaseSync {
  if (!db) {
    mkdirSync(DATA_DIR, { recursive: true });
    db = new DatabaseSync(path.join(DATA_DIR, "progress.db"));
    db.exec(`
      CREATE TABLE IF NOT EXISTS progress (
        topic TEXT NOT NULL,
        item TEXT NOT NULL,          -- talk:<教材>:<番号> / kill:<問題id> / flag:<id> / defense / ura:flag:<id>
                                     -- (RPG化より前の記録: explain / quiz)
        score REAL,                  -- quiz の正答率(0〜1)。それ以外は NULL
        completed_at TEXT NOT NULL,
        PRIMARY KEY (topic, item)
      );
    `);
  }
  return db;
}

export type ProgressRow = { item: string; score: number | null; completed_at: string };

export function getProgress(topic: string): Map<string, ProgressRow> {
  const rows = getDb()
    .prepare("SELECT item, score, completed_at FROM progress WHERE topic = ?")
    .all(topic) as ProgressRow[];
  return new Map(rows.map((r) => [r.item, r]));
}

export function markDone(topic: string, item: string): void {
  getDb()
    .prepare(
      `INSERT INTO progress (topic, item, score, completed_at) VALUES (?, ?, NULL, datetime('now', 'localtime'))
       ON CONFLICT (topic, item) DO NOTHING`,
    )
    .run(topic, item);
}

export function resetProgress(topic: string): void {
  getDb().prepare("DELETE FROM progress WHERE topic = ?").run(topic);
}

/** すべての進捗(＝レベル・経験値のもと)を消す。セーブデータの完全リセット。 */
export function resetAllProgress(): void {
  getDb().prepare("DELETE FROM progress").run();
}
