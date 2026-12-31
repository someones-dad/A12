/** 魔王が出す問題(最後のテーマの最後の1問)。倒すと裏ステージのある地下への封印が解ける */
export function lordOf<T extends { slug: string; questionIds: string[] }>(topics: T[]): { slug: string; question: string } {
  const last = topics.at(-1)!;
  return { slug: last.slug, question: last.questionIds.at(-1)! };
}
