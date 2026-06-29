import React, { useState, useMemo } from 'react';
import type { GameData, LocationPoint, RuntimeGameState } from '../data/types';
import { findTriggeredEvents } from '../state/game-state';

// ─── Icons ───
function IconLock(size = 14, stroke = 'currentColor') {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size }}>
      <rect x={5} y={11} width={14} height={9} rx={2} />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
function IconX(size = 14, stroke = 'currentColor') {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size }}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

// ─── Area position ───
function areaPos(areaId: string, gameData: GameData): { x: number; y: number } {
  const area = (gameData.areas || []).find(a => a.id === areaId);
  if (area?.mapX != null && area?.mapY != null) return { x: area.mapX, y: area.mapY };
  return { x: 57, y: 76 };
}

// ─── Group area → zone → point ───
function groupByArea(gameData: GameData) {
  const areas = gameData.areas || [];
  const zones = gameData.zones || [];
  const points = gameData.points || [];
  return areas.map(area => {
    const a = area as any;
    return {
      areaId: area.id,
      areaName: area.name,
      areaEmoji: area.emoji || a.emoji || '',
      areaEn: a.enName || a.nameEn || a.en || a.romaji || '',
      areaSub: a.description || a.subtitle || a.desc || '',
      zones: zones.filter(z => z.areaId === area.id).map(zone => ({
        zoneId: zone.id, zoneName: zone.name,
        zoneDesc: (zone as any).description || '',
        points: points.filter(p => p.zoneId === zone.id),
      })),
    };
  });
}

// ─── Props ───
interface MapViewProps { gameData: GameData; state: RuntimeGameState; onStartEvent: (eventId: string) => void; }

export function MapView({ gameData, state, onStartEvent }: MapViewProps) {
  const [activeAreaId, setActiveAreaId] = useState<string | null>(null);
  const [tooltipHover, setTooltipHover] = useState(false);
  const hideTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const open = (id: string) => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    setActiveAreaId(id);
  };
  const close = () => {
    hideTimer.current = setTimeout(() => {
      if (!tooltipHover) setActiveAreaId(null);
    }, 180);
  };

  const areaGroups = useMemo(() => groupByArea(gameData), [gameData]);

  const eventsByPoint = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const p of (gameData.points || [])) m.set(p.id, findTriggeredEvents(state, p.id, gameData));
    return m;
  }, [state, gameData]);

  const showTooltip = !!(activeAreaId && (tooltipHover || activeAreaId));
  const activeArea = activeAreaId ? areaGroups.find(g => g.areaId === activeAreaId) : null;

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* Map — full width */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: 'var(--surface)' }}>
        <img
          src="./oahu-map.png" alt="O'ahu Map"
          style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'center center' }}
        />
        {/* Tag */}
        <div style={{ position: 'absolute', left: 24, top: 14, zIndex: 6 }}>
          <div style={{
            fontFamily: 'var(--f-mono)', fontSize: 10, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase',
            color: 'var(--text-faint)',
          }}>
            O'ahu · 探索地图
          </div>
        </div>

        {/* Legend */}
        <div style={{
          position: 'absolute', right: 24, bottom: 14, zIndex: 6, display: 'flex', alignItems: 'center', gap: 10,
          fontFamily: 'var(--f-mono)', fontSize: 9.5, fontWeight: 500, letterSpacing: '0.04em',
          color: 'var(--text-faint)',
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--pink)', opacity: 0.7 }} />
            已解锁
          </span>
          <span style={{ width: 1, height: 8, background: 'var(--line)', borderRadius: 'var(--r-pill)' }} />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', border: '1px dashed var(--line-strong)' }} />
            未解锁
          </span>
        </div>

        {/* Markers */}
        {areaGroups.map(area => {
          const pos = areaPos(area.areaId, gameData);
          const isActive = activeAreaId === area.areaId;
          const allPoints = area.zones.flatMap(z => z.points);
          const anyUnlocked = allPoints.some(p => state.unlockedPointIds.includes(p.id));
          const mode = anyUnlocked ? 'unlocked' : 'locked';
          const scale = isActive ? 1.2 : 1;

          const nodeStyle: any = {
            position: 'relative', display: 'grid', placeItems: 'center', borderRadius: '50%',
            transform: `scale(${scale})`, transition: 'transform .25s var(--spring), box-shadow .25s var(--ease)',
          };
          const nodeChildren: any[] = [];
          if (mode === 'unlocked') {
            Object.assign(nodeStyle, { width: 13, height: 13, background: 'var(--surface-2)', border: '2px solid var(--pink-line)', boxShadow: 'var(--e1)' });
            nodeChildren.push(<div key="dot" style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--pink)' }} />);
          } else {
            Object.assign(nodeStyle, {
              width: 20, height: 20, background: 'radial-gradient(circle at 50% 38%, var(--surface-2), rgba(150,110,95,0.10))',
              border: '1.5px dashed var(--line-strong)', opacity: 0.6, filter: 'grayscale(0.3)',
            });
            nodeChildren.push(<div key="lk" style={{ color: 'var(--text-faint)', display: 'grid', placeItems: 'center' }}>{IconLock(9, 'var(--text-faint)')}</div>);
          }

          return (
            <div
              key={area.areaId} role="button" tabIndex={0} aria-label={area.areaName} title={area.areaName}
              onClick={() => activeAreaId === area.areaId ? close() : open(area.areaId)}
              onMouseEnter={() => open(area.areaId)}
              onMouseLeave={() => close()}
              style={{
                position: 'absolute', left: `${pos.x}%`, top: `${pos.y}%`,
                transform: 'translate(-50%, -50%)', cursor: 'pointer', zIndex: isActive ? 8 : 5,
                padding: '12px',
              }}
            >
              <div style={nodeStyle}>{nodeChildren}</div>
              {/* Name chip */}
              <div style={{
                position: 'absolute', left: '50%', top: 'calc(100% + 9px)', transform: 'translateX(-50%)',
                padding: '3px 11px', borderRadius: 'var(--r-pill)', whiteSpace: 'nowrap',
                fontFamily: 'var(--f-serif-sc)', fontWeight: 700, fontSize: 11,
                color: 'var(--text)',
                background: 'var(--surface-raised)', border: '1px solid var(--line)', boxShadow: 'var(--e2)',
                pointerEvents: 'none',
              }}>
                {area.areaName}
              </div>
            </div>
          );
        })}

        {/* Floating tooltip */}
        {showTooltip && activeArea && (() => {
          const pos = areaPos(activeArea.areaId, gameData);
          const flipLeft = pos.x > 70;
          const left = flipLeft ? `calc(${pos.x}% - 252px)` : `calc(${pos.x}% + 24px)`;
          const top = `clamp(8px, calc(${pos.y}% - 100px), calc(100% - 340px))`;

          return (
            <div
              style={{
                position: 'absolute', left, top,
                width: 228,
                background: 'var(--surface-raised)',
                borderRadius: 'var(--r-lg)',
                border: '1px solid rgba(255,255,255,0.6)',
                boxShadow: 'var(--e4), 0 0 0 1px var(--line)',
                backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
                overflow: 'hidden', zIndex: 20,
                animation: 'oU .3s cubic-bezier(0.16,1,0.3,1)',
              }}
              onMouseEnter={() => { if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; } setTooltipHover(true); }}
              onMouseLeave={() => { setTooltipHover(false); close(); }}
            >
              {/* Header */}
              <div style={{
                padding: '14px 16px 12px',
                borderBottom: '1px solid var(--line)',
                background: 'linear-gradient(180deg, var(--pink-tint), rgba(236,72,153,0.02))',
                display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
              }}>
                <div style={{ flex: 1, minWidth: 0, paddingRight: 4 }}>
                  {activeArea.areaEn ? (
                    <>
                      <div style={{ fontFamily: 'var(--f-display)', fontStyle: 'italic', fontWeight: 900, fontSize: 19, lineHeight: 1.05, color: 'var(--pink-deep)' }}>
                        {activeArea.areaEmoji ? `${activeArea.areaEmoji} ` : ''}{activeArea.areaEn}
                      </div>
                      <div style={{ fontFamily: 'var(--f-serif-sc)', fontWeight: 700, fontSize: 13.5, color: 'var(--text)', marginTop: 3 }}>{activeArea.areaName}</div>
                    </>
                  ) : (
                    <div style={{ fontFamily: 'var(--f-serif-sc)', fontWeight: 700, fontSize: 16, color: 'var(--text)', lineHeight: 1.2 }}>{activeArea.areaName}</div>
                  )}
                  {activeArea.areaSub && (
                    <div style={{
                      fontFamily: 'var(--f-quote)', fontStyle: 'italic', fontWeight: 500, fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.35,
                    }}>
                      {activeArea.areaSub}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => { setActiveAreaId(null); setTooltipHover(false); }}
                  style={{
                    flex: 'none', width: 26, height: 26, borderRadius: '50%', border: 'none', cursor: 'pointer',
                    background: 'rgba(0,0,0,0.05)', display: 'grid', placeItems: 'center', color: 'var(--text-faint)',
                    transition: 'background .2s',
                  }}
                  onMouseEnter={(e: any) => { e.currentTarget.style.background = 'rgba(0,0,0,0.10)'; }}
                  onMouseLeave={(e: any) => { e.currentTarget.style.background = 'rgba(0,0,0,0.05)'; }}
                >
                  {IconX(13)}
                </button>
              </div>

              {/* Body */}
              <div style={{ maxHeight: 248, overflow: 'auto', padding: '4px 0 0' }}>
                {activeArea.zones.length === 0 ? (
                  <div style={{ padding: '22px 16px', textAlign: 'center', fontSize: 12, color: 'var(--text-faint)', fontFamily: 'var(--f-quote)', fontStyle: 'italic' }}>
                    暂无探索地点
                  </div>
                ) : (
                  activeArea.zones.map((zone, zi) => (
                    <div key={zone.zoneId} style={{ padding: '0 16px' }}>
                      <div style={{ marginTop: zi === 0 ? 4 : 10, marginBottom: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                          <span style={{
                            fontFamily: 'var(--f-mono)', fontWeight: 600, fontSize: 9.5, letterSpacing: '0.10em', textTransform: 'uppercase',
                            color: 'var(--text-muted)', whiteSpace: 'nowrap',
                          }}>
                            {zone.zoneName}
                          </span>
                          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
                        </div>
                        {zone.zoneDesc && (
                          <div style={{
                            fontSize: 10.5, color: 'var(--text-faint)', fontFamily: 'var(--f-quote)', fontStyle: 'italic',
                            lineHeight: 1.4, marginTop: 3,
                          }}>
                            {zone.zoneDesc}
                          </div>
                        )}
                      </div>
                      {zone.points.map((point: LocationPoint) => {
                        const unlocked = state.unlockedPointIds.includes(point.id);
                        const events = unlocked ? (eventsByPoint.get(point.id) || []) : [];
                        const clickable = unlocked && events.length > 0;
                        const idle = unlocked && events.length === 0;
                        const isEncounter = events.some((e: any) => e.type === '邂逅事件');

                        const rowStyle: any = {
                          display: 'flex', alignItems: 'flex-start', gap: 7, padding: '7px 0',
                          cursor: clickable ? 'pointer' : 'default',
                          opacity: idle ? 0.7 : 1,
                          borderRadius: 'var(--r-xs)',
                          transition: 'background .3s cubic-bezier(0.16,1,0.3,1), opacity .3s',
                        };

                        return (
                          <div
                            key={point.id}
                            style={rowStyle}
                            {...(clickable ? {
                              role: 'button',
                              tabIndex: 0,
                              onClick: (e: any) => { e.stopPropagation(); const id = events[0].id; setActiveAreaId(null); onStartEvent(id); },
                              onMouseEnter: (e: any) => { e.currentTarget.style.background = 'var(--pink-tint)'; },
                              onMouseLeave: (e: any) => { e.currentTarget.style.background = 'transparent'; },
                            } : {})}
                          >
                            {unlocked ? (
                              <span style={{ flex: 'none', fontSize: 16, lineHeight: 1, width: 22, textAlign: 'center', paddingTop: 1 }}>{point.emoji || '\u{1F4CD}'}</span>
                            ) : (
                              <span style={{ flex: 'none', width: 20, height: 20, borderRadius: '50%', background: 'rgba(120,90,100,0.05)', display: 'grid', placeItems: 'center', marginTop: 1 }}>{IconLock(10, 'rgba(140,100,110,0.28)')}</span>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {unlocked ? (
                                <>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                    <span style={{ fontFamily: 'var(--f-serif-sc)', fontWeight: 700, fontSize: 13.5, color: idle ? 'var(--text-faint)' : 'var(--text)', lineHeight: 1.35 }}>{point.name}</span>
                                    {isEncounter && <span style={{ flex: 'none', fontSize: 11, lineHeight: 1, opacity: idle ? 0.5 : 1, animation: 'floatGentle 4s ease-in-out infinite' }}>💕</span>}
                                    {clickable && <span style={{ flex: 'none', fontFamily: 'var(--f-mono)', fontWeight: 700, fontSize: 9, letterSpacing: '0.08em', color: 'var(--pink)', opacity: 0.7, marginLeft: 'auto', paddingLeft: 12 }}>GO</span>}
                                  </div>
                                  {point.description && <div style={{ fontSize: 10.5, color: 'var(--text-faint)', lineHeight: 1.4, marginTop: 1 }}>{point.description}</div>}
                                </>
                              ) : (
                                <>
                                  <div style={{ fontFamily: 'var(--f-quote)', fontStyle: 'italic', fontWeight: 500, fontSize: 13, color: 'rgba(130,90,100,0.38)', lineHeight: 1.35 }}>？？？</div>
                                  <div style={{ fontSize: 10, color: 'rgba(150,110,120,0.28)', fontFamily: 'var(--f-quote)', fontStyle: 'italic', lineHeight: 1.4, marginTop: 1 }}>尚未发现此地</div>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
              {/* Scroll fade */}
              <div style={{
                position: 'sticky', bottom: 0, left: 0, right: 0, height: 20,
                background: 'linear-gradient(180deg, transparent, var(--surface-raised))',
                pointerEvents: 'none',
              }} />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
