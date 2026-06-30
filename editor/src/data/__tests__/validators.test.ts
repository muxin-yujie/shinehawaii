import { describe, expect, it } from 'vitest';
import { validateAll } from '../validators';
import type { GameData, SceneElement, ScenePrompt } from '../types';

function makeElement(overrides: Partial<SceneElement> = {}): SceneElement {
  return {
    id: 'el_1',
    element_id: 'el_1',
    element_name: 'element',
    type: 'end_event',
    order: 0,
    ai_prompt: '',
    speakerId: '',
    generateMode: 'preset',
    textEn: '',
    textZh: '',
    goal: '',
    mood: '',
    allowed_topics: [],
    forbidden_topics: [],
    min_turns: 0,
    max_turns: 0,
    completion_condition: '',
    stop_keywords: [],
    states: [],
    choiceOptions: [],
    choiceDotPositions: {},
    rewardType: '纪念品',
    rewardName: '',
    rewardDesc: '',
    rewardIcon: '',
    rewardAssetId: '',
    routeAction: 'return_map',
    targetEventId: '',
    ...overrides,
  };
}

function makeScene(elements: SceneElement[]): ScenePrompt {
  return {
    id: 'scene_1',
    name: 'scene',
    eventId: 'ev_1',
    order: 0,
    backgroundAssetId: '',
    characterAssetIds: [],
    mood: 'neutral',
    aiPrompt: '',
    aiContext: '',
    narrationEn: '',
    narrationZh: '',
    defaultNextSceneId: '',
    branches: [],
    rewardIds: [],
    sceneBlocks: [{ id: 'blk_1', scene_id: 'blk_1', scene_name: 'test', order: 0, elements, backgroundAssetId: '', musicAssetId: '', sfxAssetIds: [], location: '', timeOfDay: '', weather: '', mood: '', characterAssetIds: [], charPositions: {}, transition: 'none', branches: [] }],
  } as any;
}

function makeData(sceneElements: SceneElement[]): GameData {
  return {
    areas: [],
    zones: [],
    points: [],
    characters: [],
    events: [
      {
        id: 'ev_1',
        name: 'Event 1',
        type: '普通事件',
        day: 'Day1',
        timeSlot: '上午',
        pointId: 'p1',
        zoneId: '',
        characterIds: [],
        prerequisiteEventIds: [],
        rewardIds: [],
        nextEventIds: [],
        dialogueId: '',
        description: '',
      },
      {
        id: 'ev_2',
        name: 'Event 2',
        type: '普通事件',
        day: 'Day1',
        timeSlot: '上午',
        pointId: 'p2',
        zoneId: '',
        characterIds: [],
        prerequisiteEventIds: [],
        rewardIds: [],
        nextEventIds: [],
        dialogueId: '',
        description: '',
      },
    ],
    scenePrompts: [makeScene(sceneElements)],
    rewards: [],
    assets: [],
    dictionary: [],
    endingRules: [],
  };
}

describe('validateAll end_event', () => {
  it('return_map 无报错', () => {
    const errors = validateAll(makeData([makeElement({ routeAction: 'return_map', targetEventId: '' })]));
    expect(errors.filter(e => e.category === 'scene')).toEqual([]);
  });

  it('next_event 正常 无报错', () => {
    const errors = validateAll(makeData([makeElement({ routeAction: 'next_event', targetEventId: 'ev_2' })]));
    expect(errors.filter(e => e.category === 'scene')).toEqual([]);
  });

  it('ending 无报错', () => {
    const errors = validateAll(makeData([makeElement({ routeAction: 'ending', targetEventId: '' })]));
    expect(errors.filter(e => e.category === 'scene')).toEqual([]);
  });

  it('next_event 缺 targetEventId 报错', () => {
    const errors = validateAll(makeData([makeElement({ routeAction: 'next_event', targetEventId: '' })]));
    expect(errors.some(e => e.category === 'scene' && e.type === 'error')).toBe(true);
  });

  it('多个 end_event 警告', () => {
    const errors = validateAll(
      makeData([
        makeElement({ id: 'el_1', element_id: 'el_1' }),
        makeElement({ id: 'el_2', element_id: 'el_2' }),
      ])
    );
    expect(errors.some(e => e.category === 'scene' && e.type === 'warning')).toBe(true);
  });
});
