import React, { useState } from 'react';
import { GameEvent } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';

interface Props {
  events: GameEvent[];
  locations: { id: string; name: string }[];
  onSelectEvent: (id: string) => void;
}

const DAYS = ['Day1', 'Day2', 'Day3', 'Day4', 'Day5', 'Day6'];
const SLOTS = ['上午', '下午', '晚上'];

const FIXED_SLOTS: Record<string, { slot: string; label: string }[]> = {
  Day1: [{ slot: '上午', label: '机场新手引导 (固定)' }],
  Day5: [{ slot: '晚上', label: '告别时刻 (建议)' }],
  Day6: [{ slot: '上午', label: '机场结算 (固定)' }],
};

export const ScheduleManager = React.memo<Props>(({ events, locations, onSelectEvent }) => {
  const [selectedCell, setSelectedCell] = useState<{ day: string; slot: string } | null>(null);

  const getEvents = (day: string, slot: string) =>
    events.filter(e => e.day === day && e.timeSlot === slot);

  const cellEvents = selectedCell ? getEvents(selectedCell.day, selectedCell.slot) : [];

  const locName = (id: string) => locations.find(l => l.id === id)?.name || id;

  const typeStyle = (t: string): React.CSSProperties => {
    const map: Record<string, string> = {
      '强制事件': '#FFD1E3', '邂逅事件': '#FFE0F0', '旅行线索': '#E0E7FF',
      '美食事件': '#FEF3C7', '购物事件': '#D1FAE5', '告别事件': '#FFE4E1',
    };
    return { background: map[t] || '#FFE8F0', fontWeight: t === '强制事件' ? 700 : 400 };
  };

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <h3 style={{ fontSize: 15, color: 'var(--title)', marginBottom: 12 }}>日程表 — Day1 ~ Day6</h3>
          <div className="schedule-grid">
            <div className="schedule-cell header"></div>
            {SLOTS.map(s => <div key={s} className="schedule-cell header">{s}</div>)}
            {DAYS.map(day => (
              <React.Fragment key={day}>
                <div className="schedule-cell day">{day}</div>
                {SLOTS.map(slot => {
                  const evs = getEvents(day, slot);
                  const isSelected = selectedCell?.day === day && selectedCell?.slot === slot;
                  const fixed = FIXED_SLOTS[day]?.find(f => f.slot === slot);
                  return (
                    <div key={slot} className="schedule-cell"
                      style={isSelected ? { borderColor: 'var(--pink)', boxShadow: '0 0 0 2px #FFD1E3' } : {}}
                      onClick={() => setSelectedCell({ day, slot })}>
                      {fixed && <div style={{ fontSize: 9, color: 'var(--muted)', marginBottom: 2 }}>{fixed.label}</div>}
                      {evs.map(ev => (
                        <span key={ev.id} className="schedule-event"
                          style={typeStyle(ev.type)}
                          onClick={e => { e.stopPropagation(); onSelectEvent(ev.id); }}>
                          {ev.name}
                        </span>
                      ))}
                      {evs.length === 0 && !fixed && (
                        <div style={{ fontSize: 10, color: '#ccc', textAlign: 'center', paddingTop: 8 }}>—</div>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      <PropertyPanel title={selectedCell ? `${selectedCell.day} ${selectedCell.slot}` : '日程详情'}>
        {selectedCell && (
          <div>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
              该时段共 {cellEvents.length} 个事件
            </p>
            {cellEvents.map(ev => (
              <div key={ev.id} className="card"
                style={{ cursor: 'pointer' }}
                onClick={() => onSelectEvent(ev.id)}>
                <div className="card-head">
                  <strong style={{ fontSize: 13 }}>{ev.name}</strong>
                  <span className="tag pink">{ev.type}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                  📍 {locName(ev.pointId)} | 👤 {ev.characterIds.join(', ') || '无'}
                </div>
              </div>
            ))}
            {cellEvents.length === 0 && <div className="prop-empty">该时段暂无事件</div>}
          </div>
        )}
      </PropertyPanel>
    </div>
  );
});
