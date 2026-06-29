import { useState, useRef, useEffect, useCallback } from 'react';

interface DragResizeState {
  x: number; y: number; w: number; h: number;
}

export function useDragResize(initialPos: { x: number; y: number }, initialSize: { w: number; h: number }, minW = 300, minH = 300) {
  const [pos, setPos] = useState(initialPos);
  const [size, setSize] = useState(initialSize);
  const [dragging, setDragging] = useState(false);
  const [resizing, setResizing] = useState(false);
  const dragRef = useRef({ x: 0, y: 0, px: 0, py: 0, pw: 0, ph: 0 });

  const onDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    dragRef.current = { ...dragRef.current, x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
  }, [pos]);

  const onResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setResizing(true);
    dragRef.current = { ...dragRef.current, x: e.clientX, y: e.clientY, pw: size.w, ph: size.h };
  }, [size]);

  useEffect(() => {
    if (!dragging && !resizing) return;
    const onMove = (e: MouseEvent) => {
      e.preventDefault();
      if (dragging) {
        setPos({
          x: dragRef.current.px + e.clientX - dragRef.current.x,
          y: dragRef.current.py + e.clientY - dragRef.current.y,
        });
      }
      if (resizing) {
        setSize({
          w: Math.max(minW, dragRef.current.pw + e.clientX - dragRef.current.x),
          h: Math.max(minH, dragRef.current.ph + e.clientY - dragRef.current.y),
        });
      }
    };
    const onUp = (e: MouseEvent) => { e.preventDefault(); setDragging(false); setResizing(false); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
  }, [dragging, resizing, minW, minH]);

  return { pos, size, dragging, resizing, onDragStart, onResizeStart };
}
