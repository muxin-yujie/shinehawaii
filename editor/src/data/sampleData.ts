import { GameData } from './types';

export function createEmptyGameData(): GameData {
  return {
    areas: [], zones: [], points: [],
    characters: [], events: [], scenePrompts: [],
    rewards: [], assets: [], endingRules: [], dictionary: [],
  };
}
