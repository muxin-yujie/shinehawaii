import React, { useState } from 'react';
import { LocationArea, LocationZone, LocationPoint } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { DayTimePicker } from '../components/DayTimePicker';
import { idGen } from './utils';

interface Props {
  areas: LocationArea[];
  zones: LocationZone[];
  points: LocationPoint[];
  onChangeAreas: (as: LocationArea[]) => void;
  onChangeZones: (zs: LocationZone[]) => void;
  onChangePoints: (ps: LocationPoint[]) => void;
  assets: { id: string; name: string }[];
}

type Selection =
  | { type: 'area'; id: string }
  | { type: 'zone'; id: string }
  | { type: 'point'; id: string }
  | null;

export const LocationManager = React.memo<Props>(({
  areas, zones, points, onChangeAreas, onChangeZones, onChangePoints, assets,
}) => {
  const [sel, setSel] = useState<Selection>(null);
  const [addingArea, setAddingArea] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [addingZoneUnder, setAddingZoneUnder] = useState<string | null>(null);
  const [newZoneName, setNewZoneName] = useState('');
  const [addingPointUnder, setAddingPointUnder] = useState<string | null>(null);
  const [newPointName, setNewPointName] = useState('');

  const selectedArea = sel?.type === 'area' ? areas.find(a => a.id === sel.id) : null;
  const selectedZone = sel?.type === 'zone' ? zones.find(z => z.id === sel.id) : null;
  const selectedPoint = sel?.type === 'point' ? points.find(p => p.id === sel.id) : null;

  // ---- Add functions ----
  const addArea = () => {
    const name = newAreaName.trim();
    if (!name) return;
    const na: LocationArea = { id: idGen('area'), name, emoji: '', description: '', availableDays: ['Day1','Day2','Day3','Day4','Day5','Day6'], availableTimeSlots: ['上午','下午','晚上'] };
    onChangeAreas([...areas, na]);
    setSel({ type: 'area', id: na.id });
    setAddingArea(false); setNewAreaName('');
  };

  const addZone = (areaId: string) => {
    const name = newZoneName.trim();
    if (!name) return;
    const nz: LocationZone = { id: idGen('zone'), name, areaId, emoji: '', description: '', availableDays: ['Day1','Day2','Day3','Day4','Day5','Day6'], availableTimeSlots: ['上午','下午','晚上'] };
    onChangeZones([...zones, nz]);
    setSel({ type: 'zone', id: nz.id });
    setAddingZoneUnder(null); setNewZoneName('');
  };

  const addPoint = (zoneId: string) => {
    const name = newPointName.trim();
    if (!name) return;
    const np: LocationPoint = {
      id: idGen('point'), name, zoneId, emoji: '', description: '',
      availableDays: ['Day1','Day2','Day3','Day4','Day5'],
      availableTimeSlots: ['上午','下午'],
      mainFunction: '普通事件', backgroundAssetId: '',
    };
    onChangePoints([...points, np]);
    setSel({ type: 'point', id: np.id });
    setAddingPointUnder(null); setNewPointName('');
  };

  // ---- Delete functions ----
  const delPoint = (id: string) => {
    if (confirm('删除此三级地点？')) {
      onChangePoints(points.filter(p => p.id !== id));
      if (sel?.type === 'point' && sel.id === id) setSel(null);
    }
  };

  const delZone = (id: string) => {
    const childCount = points.filter(p => p.zoneId === id).length;
    if (confirm(`删除此二级地点及其下 ${childCount} 个三级？`)) {
      onChangeZones(zones.filter(z => z.id !== id));
      onChangePoints(points.filter(p => p.zoneId !== id));
      if (sel?.type === 'zone' && sel.id === id) setSel(null);
      if (sel?.type === 'point' && selectedPoint?.zoneId === id) setSel(null);
    }
  };

  const delArea = (id: string) => {
    const childZones = zones.filter(z => z.areaId === id);
    const childPoints = points.filter(p => childZones.some(z => z.id === p.zoneId));
    if (confirm(`删除此一级地点及其下 ${childZones.length} 个二级、${childPoints.length} 个三级？`)) {
      onChangeAreas(areas.filter(a => a.id !== id));
      onChangeZones(zones.filter(z => z.areaId !== id));
      onChangePoints(points.filter(p => !childZones.some(z => z.id === p.zoneId)));
      if (sel?.type === 'area' && sel.id === id) setSel(null);
    }
  };

  // ---- Update functions ----
  const updateArea = (a: LocationArea) => onChangeAreas(areas.map(x => x.id === a.id ? a : x));
  const updateZone = (z: LocationZone) => onChangeZones(zones.map(x => x.id === z.id ? z : x));
  const updatePoint = (p: LocationPoint) => onChangePoints(points.map(x => x.id === p.id ? p : x));

  // ---- Right Panel ----
  const renderPanel = () => {
    if (sel?.type === 'area' && selectedArea) {
      const a = selectedArea;
      const childZones = zones.filter(z => z.areaId === a.id);
      const childPoints = points.filter(p => childZones.some(z => z.id === p.zoneId));
      return (
        <PropertyPanel title={`${a.emoji||'📁'} ${a.name}`}>
          <div className="fg"><label>ID</label><input value={a.id} onChange={e => updateArea({ ...a, id: e.target.value })} /></div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 60px',gap:'0 8px'}}>
            <div className="fg"><label>名称</label><input value={a.name} onChange={e => updateArea({ ...a, name: e.target.value })} /></div>
            <div className="fg"><label>Emoji</label><input value={a.emoji||''} onChange={e => updateArea({ ...a, emoji: e.target.value })} placeholder="🏖️" style={{textAlign:'center',fontSize:16}} /></div>
          </div>
          <div className="fg"><label>描述</label><textarea value={a.description} onChange={e => updateArea({ ...a, description: e.target.value })} /></div>
          <DayTimePicker
            availableDays={a.availableDays || []}
            availableTimeSlots={a.availableTimeSlots || []}
            onChangeDays={days => updateArea({ ...a, availableDays: days })}
            onChangeSlots={slots => updateArea({ ...a, availableTimeSlots: slots })}
          />
          <div style={{ marginTop: 14, padding: 12, background: '#FFF9FB', borderRadius: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--title)', marginBottom: 6 }}>📊 统计</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ textAlign: 'center', padding: 10, background: '#fff', borderRadius: 8, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--pink)' }}>{childZones.length}</div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>二级地点</div>
              </div>
              <div style={{ textAlign: 'center', padding: 10, background: '#fff', borderRadius: 8, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--pink)' }}>{childPoints.length}</div>
                <div style={{ fontSize: 10, color: 'var(--muted)' }}>三级地点</div>
              </div>
            </div>
          </div>
          {/* ── Map position editor ── */}
          <div className="fg" style={{ marginTop: 8 }}>
            <label>地图标记位置 (点击/拖动圆点)</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
              <input type="number" value={a.mapX ?? 50} min={0} max={100} step={1}
                onChange={e => updateArea({ ...a, mapX: Number(e.target.value) })}
                style={{ width: 60, textAlign: 'center' }} title="X %" />
              <input type="number" value={a.mapY ?? 50} min={0} max={100} step={1}
                onChange={e => updateArea({ ...a, mapY: Number(e.target.value) })}
                style={{ width: 60, textAlign: 'center' }} title="Y %" />
            </div>
          </div>
          <MapDotDragger
            x={a.mapX ?? 50} y={a.mapY ?? 50}
            onChange={(x, y) => updateArea({ ...a, mapX: Math.round(x), mapY: Math.round(y) })}
          />
          <button className="btn btn-danger btn-sm" style={{ width: '100%', marginTop: 12 }} onClick={() => delArea(a.id)}>🗑 删除此一级地点</button>
        </PropertyPanel>
      );
    }

    if (sel?.type === 'zone' && selectedZone) {
      const z = selectedZone;
      const parent = areas.find(a => a.id === z.areaId);
      const childPoints = points.filter(p => p.zoneId === z.id);
      return (
        <PropertyPanel title={`${z.emoji||'📂'} ${z.name}`}>
          <div className="fg"><label>所属一级地点</label><input value={parent?.name || ''} readOnly style={{ background: 'var(--clr-scene-bg)' }} /></div>
          <div className="fg"><label>ID</label><input value={z.id} onChange={e => updateZone({ ...z, id: e.target.value })} /></div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 60px',gap:'0 8px'}}>
            <div className="fg"><label>名称</label><input value={z.name} onChange={e => updateZone({ ...z, name: e.target.value })} /></div>
            <div className="fg"><label>Emoji</label><input value={z.emoji||''} onChange={e => updateZone({ ...z, emoji: e.target.value })} placeholder="🏨" style={{textAlign:'center',fontSize:16}} /></div>
          </div>
          <div className="fg"><label>描述</label><textarea value={z.description} onChange={e => updateZone({ ...z, description: e.target.value })} /></div>
          <DayTimePicker
            availableDays={z.availableDays || []}
            availableTimeSlots={z.availableTimeSlots || []}
            onChangeDays={days => updateZone({ ...z, availableDays: days })}
            onChangeSlots={slots => updateZone({ ...z, availableTimeSlots: slots })}
          />
          <div style={{ marginTop: 14, padding: 12, background: '#FFF9FB', borderRadius: 8 }}>
            <div style={{ textAlign: 'center', padding: 10, background: '#fff', borderRadius: 8, border: '1px solid var(--border)' }}>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--pink)' }}>{childPoints.length}</div>
              <div style={{ fontSize: 10, color: 'var(--muted)' }}>三级地点</div>
            </div>
          </div>
          <button className="btn btn-danger btn-sm" style={{ width: '100%', marginTop: 12 }} onClick={() => delZone(z.id)}>🗑 删除此二级地点</button>
        </PropertyPanel>
      );
    }

    if (sel?.type === 'point' && selectedPoint) {
      const p = selectedPoint;
      const zone = zones.find(z => z.id === p.zoneId);
      const area = zone ? areas.find(a => a.id === zone.areaId) : null;
      return (
        <PropertyPanel title={`${p.emoji||'📍'} ${p.name}`}>
          <div className="fg"><label>路径</label><input value={`${area?.name || '?'} > ${zone?.name || '?'}`} readOnly style={{ background: 'var(--clr-scene-bg)', fontSize: 10 }} /></div>
          <div className="fg"><label>ID</label><input value={p.id} onChange={e => updatePoint({ ...p, id: e.target.value })} /></div>
          <div style={{display:'grid',gridTemplateColumns:'1fr 60px',gap:'0 8px'}}>
            <div className="fg"><label>名称</label><input value={p.name} onChange={e => updatePoint({ ...p, name: e.target.value })} /></div>
            <div className="fg"><label>Emoji</label><input value={p.emoji||''} onChange={e => updatePoint({ ...p, emoji: e.target.value })} placeholder="📍" style={{textAlign:'center',fontSize:16}} /></div>
          </div>
          <div className="fg"><label>所属二级地点</label>
            <select value={p.zoneId} onChange={e => updatePoint({ ...p, zoneId: e.target.value })}>
              {zones.map(z => <option key={z.id} value={z.id}>{z.emoji||'📂'} {z.name}</option>)}
            </select>
          </div>
          <div className="fg"><label>描述</label><textarea value={p.description} onChange={e => updatePoint({ ...p, description: e.target.value })} /></div>
          <DayTimePicker
            availableDays={p.availableDays}
            availableTimeSlots={p.availableTimeSlots}
            onChangeDays={days => updatePoint({ ...p, availableDays: days })}
            onChangeSlots={slots => updatePoint({ ...p, availableTimeSlots: slots })}
          />
          <div className="fg"><label>主要功能</label>
            <select value={p.mainFunction} onChange={e => updatePoint({ ...p, mainFunction: e.target.value })}>
              {['强制事件','普通事件','邂逅事件','旅行线索','购物事件','美食事件','告别事件'].map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div className="fg"><label>绑定背景图</label>
            <select value={p.backgroundAssetId} onChange={e => updatePoint({ ...p, backgroundAssetId: e.target.value })}>
              <option value="">(无)</option>
              {assets.filter(a => a.id.startsWith('bg_')).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <button className="btn btn-danger btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={() => delPoint(p.id)}>🗑 删除此三级地点</button>
        </PropertyPanel>
      );
    }

    return null;
  };

  // ---- Render Tree ----
  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <h3 style={{ fontSize: 15, color: 'var(--title)', marginBottom: 14 }}>地点树</h3>

          {areas.map(area => {
            const areaZones = zones.filter(z => z.areaId === area.id);
            const isAreaSel = sel?.type === 'area' && sel.id === area.id;
            return (
              <div key={area.id} style={{
                marginBottom: 14, background: isAreaSel ? '#FFE8F0' : '#FFF9FB',
                borderRadius: 10, padding: 10,
                border: isAreaSel ? '1.5px solid var(--pink)' : '1px solid transparent',
              }}>
                {/* --- Area row --- */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span onClick={() => setSel({ type: 'area', id: area.id })}
                    style={{ fontWeight: 700, fontSize: 14, color: 'var(--title)', cursor: 'pointer', padding: '2px 6px', borderRadius: 4 }}
                    onMouseEnter={e => (e.currentTarget.style.background = '#FFD1E3')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    {area.emoji || '📁'} {area.name}
                  </span>
                  <button className="btn btn-ghost btn-xs" onClick={() => { setAddingZoneUnder(area.id); setNewZoneName(''); }}>
                    + 二级地点
                  </button>
                </div>

                {addingZoneUnder === area.id && (
                  <div style={{ marginBottom: 8, display: 'flex', gap: 6 }}>
                    <input autoFocus value={newZoneName} onChange={e => setNewZoneName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') addZone(area.id); if (e.key === 'Escape') setAddingZoneUnder(null); }}
                      placeholder="二级地点名称" style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--pink)', borderRadius: 6, fontSize: 12, outline: 'none' }} />
                    <button className="btn btn-pri btn-xs" onClick={() => addZone(area.id)}>确认</button>
                    <button className="btn btn-ghost btn-xs" onClick={() => setAddingZoneUnder(null)}>取消</button>
                  </div>
                )}

                {/* --- Zones --- */}
                {areaZones.map(zone => {
                  const zonePoints = points.filter(p => p.zoneId === zone.id);
                  const isZoneSel = sel?.type === 'zone' && sel.id === zone.id;
                  return (
                    <div key={zone.id} style={{
                      marginLeft: 18, borderLeft: '2px solid #FFD1E3', paddingLeft: 12, marginBottom: 6,
                      background: isZoneSel ? '#FFE8F0' : 'transparent', borderRadius: 6,
                      padding: isZoneSel ? '4px 8px' : '0', border: isZoneSel ? '1px solid var(--pink)' : '1px solid transparent',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span onClick={() => setSel({ type: 'zone', id: zone.id })}
                          style={{ fontWeight: 600, fontSize: 13, color: 'var(--pink)', cursor: 'pointer', padding: '2px 4px', borderRadius: 4 }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#FFD1E3')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                          {zone.emoji || '📂'} {zone.name}
                        </span>
                        <button className="btn btn-ghost btn-xs" style={{ fontSize: 10, padding: '1px 6px' }}
                          onClick={() => { setAddingPointUnder(zone.id); setNewPointName(''); }}>
                          + 三级地点
                        </button>
                      </div>

                      {addingPointUnder === zone.id && (
                        <div style={{ margin: '6px 0', display: 'flex', gap: 6 }}>
                          <input autoFocus value={newPointName} onChange={e => setNewPointName(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') addPoint(zone.id); if (e.key === 'Escape') setAddingPointUnder(null); }}
                            placeholder="三级地点名称" style={{ flex: 1, padding: '5px 8px', border: '1px solid var(--pink)', borderRadius: 6, fontSize: 12, outline: 'none' }} />
                          <button className="btn btn-pri btn-xs" onClick={() => addPoint(zone.id)}>确认</button>
                          <button className="btn btn-ghost btn-xs" onClick={() => setAddingPointUnder(null)}>取消</button>
                        </div>
                      )}

                      {zonePoints.map(p => {
                        const isPtSel = sel?.type === 'point' && sel.id === p.id;
                        return (
                          <div key={p.id} className={`tree-item tree-level3${isPtSel ? ' selected' : ''}`}
                            onClick={() => setSel({ type: 'point', id: p.id })}>
                            <span>{p.emoji || '📍'} {p.name}</span>
                            <div className="tree-item-actions">
                              <span className="tag pink" style={{ fontSize: 9 }}>{p.mainFunction}</span>
                              <button className="btn btn-sm btn-danger" style={{ padding: '1px 6px', fontSize: 10 }}
                                onClick={e => { e.stopPropagation(); delPoint(p.id); }}>×</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Add Area */}
          {addingArea ? (
            <div style={{ display: 'flex', gap: 8, padding: '10px 14px', background: '#FFF9FB', borderRadius: 10, border: '1.5px dashed var(--pink)' }}>
              <input autoFocus value={newAreaName} onChange={e => setNewAreaName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') addArea(); if (e.key === 'Escape') { setAddingArea(false); setNewAreaName(''); } }}
                placeholder="一级地点名称，如：钻石头山"
                style={{ flex: 1, padding: '8px 12px', border: '1px solid var(--pink)', borderRadius: 6, fontSize: 13, outline: 'none' }} />
              <button className="btn btn-pri btn-sm" onClick={addArea}>确认</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setAddingArea(false); setNewAreaName(''); }}>取消</button>
            </div>
          ) : (
            <button className="btn btn-add" style={{ width: '100%', padding: '12px' }}
              onClick={() => { setAddingArea(true); setNewAreaName(''); }}>
              + 新增一级地点
            </button>
          )}
        </div>
      </div>

      {renderPanel() || (
        <PropertyPanel title="地点属性">
          <div className="prop-empty">
            <p>👆 点击左侧树中的节点</p>
            <p style={{ fontSize: 11, marginTop: 4 }}>一级 · 二级 · 三级 均可独立编辑</p>
          </div>
        </PropertyPanel>
      )}
    </div>
  );
});

// ─── MapDotDragger: 小地图 + 可拖拽标记 ───
const MapDotDragger = React.memo<{ x: number; y: number; onChange: (x: number, y: number) => void }>(({ x, y, onChange }) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);

  const getXY = (e: React.MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x, y };
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  };

  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = true;
    const pos = getXY(e);
    onChange(Math.max(0, Math.min(100, pos.x)), Math.max(0, Math.min(100, pos.y)));
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging.current) return;
    const pos = getXY(e);
    onChange(Math.max(0, Math.min(100, pos.x)), Math.max(0, Math.min(100, pos.y)));
  };

  const onMouseUp = () => { dragging.current = false; };

  return React.createElement('div', {
    ref: containerRef,
    onMouseDown, onMouseMove, onMouseUp,
    onMouseLeave: onMouseUp,
    style: {
      position: 'relative', width: '100%', aspectRatio: '4/3',
      background: `url(./oahu-map.png) center/contain no-repeat`,
      backgroundSize: 'contain', backgroundColor: '#f0ece5',
      borderRadius: 8, border: '1px solid #e0d8d0',
      cursor: 'crosshair', userSelect: 'none',
      marginTop: 4, overflow: 'hidden',
    }
  },
    React.createElement('div', {
      style: {
        position: 'absolute', left: `${x}%`, top: `${y}%`,
        transform: 'translate(-50%, -50%)',
        width: 18, height: 18, borderRadius: '50%',
        background: '#EC4899', border: '2px solid #fff',
        boxShadow: '0 0 8px rgba(236,72,153,0.5), 0 2px 4px rgba(0,0,0,0.2)',
        pointerEvents: 'none',
      }
    }),
    React.createElement('div', {
      style: {
        position: 'absolute', right: 4, bottom: 4,
        fontSize: 9, color: '#999', background: 'rgba(255,255,255,0.8)',
        padding: '1px 5px', borderRadius: 3, fontFamily: 'monospace',
      }
    }, `${Math.round(x)}%, ${Math.round(y)}%`),
  );
});
