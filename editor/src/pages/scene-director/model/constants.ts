// scene-director/model/constants.ts
import type { ElementType, RewardSubType } from '../../../data/types';

export const ELEMENT_TYPES: { type: ElementType; icon: string; label: string }[] = [
  { type: 'narration', icon: '📖', label: '旁白' },
  { type: 'dialogue', icon: '💬', label: 'AI对话' },
  { type: 'monologue', icon: '💭', label: '独白' },
  { type: 'system', icon: '🤖', label: '系统助手' },
  { type: 'choice', icon: '🔀', label: '选项' },
  { type: 'reward', icon: '🎁', label: '获得' },
  { type: 'end_event', icon: '🚪', label: '事件结束' },
];

export const REWARD_TYPES: { type: RewardSubType; icon: string; label: string }[] = [
  { type: '旅行印记', icon: '🗺️', label: '印记' },
  { type: '讯息', icon: '📨', label: '讯息' },
  { type: '奖章', icon: '🏅', label: '奖章' },
  { type: '纪念品', icon: '🎀', label: '纪念品' },
  { type: '解锁地点', icon: '📍', label: '解锁地点' },
  { type: '解锁事件', icon: '✨', label: '解锁事件' },
];