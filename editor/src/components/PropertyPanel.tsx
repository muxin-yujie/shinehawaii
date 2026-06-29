import React, { ReactNode, useCallback, useEffect, useRef } from 'react';

interface PropertyPanelProps {
  title: string;
  children?: ReactNode;
}

const MIN_W = 260;
const MAX_W = 620;
const DEFAULT_W = 320;

export const PropertyPanel: React.FC<PropertyPanelProps> = ({ title, children }) => {
  const panelRef = useRef<HTMLElement>(null);
  const dragging = useRef(false);
  const startX = useRef(0);
  const startW = useRef(0);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragging.current = true;
    startX.current = e.clientX;
    startW.current = panelRef.current?.offsetWidth || DEFAULT_W;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current || !panelRef.current) return;
      const delta = startX.current - e.clientX;
      const next = Math.min(MAX_W, Math.max(MIN_W, startW.current + delta));
      panelRef.current.style.width = next + 'px';
    };
    const onMouseUp = () => {
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  return React.createElement('aside', {
    ref: panelRef,
    className: 'prop-panel',
    style: { width: DEFAULT_W },
  },
    React.createElement('div', {
      onMouseDown,
      style: {
        position: 'absolute', left: 0, top: 0, bottom: 0,
        width: 8, cursor: 'col-resize', zIndex: 10,
        background: 'rgba(236,72,153,0.15)',
      },
    }),
    React.createElement('div', { className: 'prop-panel-inner' },
      React.createElement('h3', null, title),
      children || React.createElement('div', { className: 'prop-empty' }, '← 选择一项以编辑属性'),
    ),
  );
};
