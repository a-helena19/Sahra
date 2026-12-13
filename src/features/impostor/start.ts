import type { Player } from '../../db/types';
import { getSetting, setSetting } from '../../db/settings';
import { getUsageMap, markUsed } from '../../db/usage';
import { WORDS } from '../../data/words';
import { createRound, newGame } from './engine';
import type { ImpostorConfig, ImpostorGame } from './types';

/** Picks the word (least recently used), records usage at round start, and builds the game state. */
export async function startImpostorRound(
  groupId: string,
  players: Player[],
  config: ImpostorConfig,
  roundNo = 1,
): Promise<ImpostorGame> {
  const [usage, lastCategoryId] = await Promise.all([getUsageMap(), getSetting('impostorLastCategory')]);
  const round = createRound(players, config, WORDS, usage, lastCategoryId);
  await markUsed(round.wordId);
  await setSetting('impostorLastCategory', round.categoryId);
  return newGame(groupId, players, config, round, roundNo);
}
