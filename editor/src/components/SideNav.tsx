import React from 'react';
import { PageKey } from '../data/types';

interface NavItem {
  key: PageKey;
  icon: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'locations', icon: '📍', label: '地点管理' },
  { key: 'schedule', icon: '📅', label: '日程管理' },
  { key: 'events', icon: '⚡', label: '事件管理' },
  { key: 'scenes', icon: '🎬', label: '场景导演' },
  { key: 'characters', icon: '👤', label: '角色管理' },
  { key: 'rewards', icon: '🎀', label: '奖励/纪念品' },
  { key: 'assets', icon: '🖼️', label: '图片素材库' },
  { key: 'endings', icon: '🏁', label: '结算规则' },
  { key: 'dictionary', icon: '📚', label: '旅行词典' },
];

interface SideNavProps {
  active: PageKey;
  onSelect: (key: PageKey) => void;
}

export const SideNav: React.FC<SideNavProps> = ({ active, onSelect }) => (
  <nav className="sidenav">
    <div className="sidenav-title">内容管理</div>
    {NAV_ITEMS.map(item => (
      <button
        key={item.key}
        className={`sidenav-item${active === item.key ? ' active' : ''}`}
        onClick={() => onSelect(item.key)}
      >
        <span>{item.icon}</span>
        <span>{item.label}</span>
      </button>
    ))}
  </nav>
);
