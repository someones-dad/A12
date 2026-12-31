import { Game } from "@/game/Game";
import { getGameState, getTopicInfos } from "@/lib/state";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [topics, state] = await Promise.all([getTopicInfos(), getGameState()]);
  return <Game topics={topics} initial={state} />;
}
