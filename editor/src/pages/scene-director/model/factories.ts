// scene-director/model/factories.ts
// 从 SceneDirector.tsx 抽出的空节点工厂,字节照搬。
import type { SceneElement, SceneBlock } from '../../../data/types';
import { idGen } from '../../utils';

export const emptyElement = (order: number): SceneElement => ({
  id: idGen('elem'), element_id: '', element_name: '', type: 'dialogue', order,
  next_element_id: '', next_scene_id: '',
  ai_prompt: '', speakerId: '', generateMode: 'preset', textEn: '', textZh: '',
  backgroundAssetId: undefined, characterAssetIds: undefined,
  goal: '', mood: '', allowed_topics: [], forbidden_topics: [],
  firstLineEn: '', firstLineZh: '',
  min_turns: 0, max_turns: 0, completion_condition: '', stop_keywords: [],
  states: [],
  aiConfig: undefined,
  example_dialogue: '',
  showWhen: undefined,
  choiceOptions: [], choiceDotPositions: {},
  rewardType: '纪念品', rewardName: '', rewardDesc: '', rewardIcon: '', rewardAssetId: '',
  routeAction: 'next_event', targetEventId: '',
});

export const emptySceneBlock = (order: number): SceneBlock => ({
  id: idGen('scn'), scene_id: '', scene_name: '', order,
  backgroundAssetId: '', musicAssetId: '__default__', sfxAssetIds: [],
  location: '', timeOfDay: '', weather: '', mood: '',
  characterAssetIds: [], charPositions: {},
  transition: 'none',
  elements: [],
  branches: [],
});