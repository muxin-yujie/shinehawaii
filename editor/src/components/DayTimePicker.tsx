import React from 'react';

interface Props {
  availableDays: string[];
  availableTimeSlots: string[];
  onChangeDays: (days: string[]) => void;
  onChangeSlots: (slots: string[]) => void;
  dayOptions?: string[];
  slotOptions?: string[];
}

const DEFAULT_DAYS = ['Day1', 'Day2', 'Day3', 'Day4', 'Day5', 'Day6'];
const DEFAULT_SLOTS = ['上午', '下午', '晚上'];

const btnStyle = (on: boolean): React.CSSProperties => ({
  padding: '4px 8px',
  borderRadius: 6,
  border: on ? '2px solid var(--clr-scene)' : '1px solid #e0e0e0',
  background: on ? '#FFF0F5' : '#fff',
  color: on ? '#E91E8A' : '#999',
  fontSize: 10,
  cursor: 'pointer',
  fontWeight: on ? 600 : 400,
});

export const DayTimePicker: React.FC<Props> = ({
  availableDays,
  availableTimeSlots,
  onChangeDays,
  onChangeSlots,
  dayOptions = DEFAULT_DAYS,
  slotOptions = DEFAULT_SLOTS,
}) => (
  <>
    <div className="fg">
      <label>开放天数</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {dayOptions.map(d => {
          const on = availableDays.includes(d);
          return (
            <button
              key={d}
              onClick={() => onChangeDays(on ? availableDays.filter(x => x !== d) : [...availableDays, d])}
              style={btnStyle(on)}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
    <div className="fg">
      <label>开放时间段</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {slotOptions.map(t => {
          const on = availableTimeSlots.includes(t);
          return (
            <button
              key={t}
              onClick={() => onChangeSlots(on ? availableTimeSlots.filter(x => x !== t) : [...availableTimeSlots, t])}
              style={btnStyle(on)}
            >
              {t}
            </button>
          );
        })}
      </div>
    </div>
  </>
);
