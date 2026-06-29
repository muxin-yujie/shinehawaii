import React from 'react';

interface SceneSidebarProps {
  eventName: string;
  eventDesc: string;
  day: string;
  timeSlot: string;
  sceneIdx: number;
  sceneTotal: number;
}

export function SceneSidebar({ eventName, eventDesc, day, timeSlot, sceneIdx, sceneTotal }: SceneSidebarProps) {
  return React.createElement('div', { className: 'sidebar' },
    React.createElement('div', { className: 'sb-event' },
      React.createElement('div', { className: 'sb-kicker' },
        React.createElement('span', { className: 'sb-kicker-icon' }, '\u{1F3AF}'), ' Current Event'),
      React.createElement('div', { className: 'sb-event-name' }, eventName),
      React.createElement('div', { className: 'sb-event-desc' }, eventDesc),
    ),
    React.createElement('div', { className: 'sb-status' },
      React.createElement('div', { className: 'sb-kicker' },
        React.createElement('span', { className: 'sb-kicker-icon' }, '\u{1F4CD}'), ' Status'),
      React.createElement('div', { className: 'sb-row' },
        React.createElement('span', { className: 'sb-label' }, 'Day'),
        React.createElement('span', { className: 'sb-val' }, `${day} ${timeSlot}`)),
      React.createElement('div', { className: 'sb-row' },
        React.createElement('span', { className: 'sb-label' }, 'Scene'),
        React.createElement('span', { className: 'sb-val' }, `${sceneIdx} / ${sceneTotal}`)),
    ),
  );
}
