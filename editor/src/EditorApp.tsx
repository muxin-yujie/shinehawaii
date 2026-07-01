import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { GameData, PageKey, ValidationError } from './data/types';
import { loadData, saveData, downloadJSON, uploadJSON, listProjects, createProject, deleteProject, renameProject, ProjectMeta, saveSnapshot, loadSnapshot, listSnapshots, deleteSnapshot, SnapshotMeta } from './data/storage';
import { SnapshotPanel } from './components/SnapshotPanel';
import { validateAll } from './data/validators';
import { buildAIContext } from './data/aiContext';

import { TopBar } from './components/TopBar';
import { SideNav } from './components/SideNav';

import { LocationManager } from './pages/LocationManager';
import { ScheduleManager } from './pages/ScheduleManager';
import { EventManager } from './pages/EventManager';
import { CharacterManager } from './pages/CharacterManager';
import { RewardManager } from './pages/RewardManager';
import { AssetLibrary } from './pages/AssetLibrary';
import { EndingRules } from './pages/EndingRules';
import { SceneDirector } from './pages/SceneDirector';
import { DictionaryPage } from './pages/DictionaryPage';
import { AiChat } from './components/AiChat';
import { ErrorBoundary } from './components/ErrorBoundary';

export const EditorApp: React.FC = () => {
  const [projects, setProjects] = useState<ProjectMeta[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string>('default');
  const [data, setData] = useState<GameData | null>(null);
  const [page, setPage] = useState<PageKey>('locations');
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [showValidation, setShowValidation] = useState(false);
  const [toast, setToast] = useState('');
  const [flowPreviewEventId, setFlowPreviewEventId] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const [loading, setLoading] = useState(true);

  // ---- 撤销/重做 ----
  const undoStack = useRef<GameData[]>([]);
  const redoStack = useRef<GameData[]>([]);
  const skipUndoRef = useRef(false);
  const MAX_UNDO = 15;

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const pushUndo = (d: GameData) => {
    if (skipUndoRef.current) return;
    try {
      const clone = JSON.parse(JSON.stringify(d));
      undoStack.current.push(clone);
      if (undoStack.current.length > MAX_UNDO) undoStack.current.shift();
      redoStack.current = [];
      setCanUndo(true);
      setCanRedo(false);
    } catch { /* 内存不够跳过 */ }
  };

  // 用 ref 保持最新值，避免 useEffect 依赖 data 导致频繁重注册
  const dataRef = useRef(data);
  dataRef.current = data;
  const pidRef = useRef(currentProjectId);
  pidRef.current = currentProjectId;

  const handleUndo = () => {
    if (undoStack.current.length === 0) return;
    if (!dataRef.current) return;
    skipUndoRef.current = true;
    // 清除防抖，避免残留的延迟保存覆盖撤销结果
    if (saveDebounceRef.current) { clearTimeout(saveDebounceRef.current); saveDebounceRef.current = undefined; }
    const prev = undoStack.current.pop()!;
    redoStack.current.push(JSON.parse(JSON.stringify(dataRef.current)));
    setData(prev);
    saveData(pidRef.current, prev);
    setCanUndo(undoStack.current.length > 0);
    setCanRedo(true);
    skipUndoRef.current = false;
    showToast('已撤销');
  };

  const handleRedo = () => {
    if (redoStack.current.length === 0) return;
    if (!dataRef.current) return;
    skipUndoRef.current = true;
    const next = redoStack.current.pop()!;
    undoStack.current.push(JSON.parse(JSON.stringify(dataRef.current)));
    setData(next);
    saveData(pidRef.current, next);
    setCanUndo(true);
    setCanRedo(redoStack.current.length > 0);
    skipUndoRef.current = false;
    showToast('已重做');
  };

  // 键盘快捷键 — 用 ref 替代 state 依赖，只注册一次
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && e.shiftKey) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- 版本快照 ----
  const [showSnapshots, setShowSnapshots] = useState(false);

  // Cleanup toast timer on unmount
  useEffect(() => {
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, []);

  // 初始化加载
  useEffect(() => {
    (async () => {
      const projs = await listProjects();
      setProjects(projs);
      const pid = projs[0]?.id || 'default';
      setCurrentProjectId(pid);
      const d = await loadData(pid);
      setData(d);
      setLoading(false);
    })();
  }, []);

  // Reload data when project changes
  useEffect(() => {
    if (!currentProjectId) return;
    (async () => {
      const d = await loadData(currentProjectId);
      setData(d);
    })();
  }, [currentProjectId]);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2000);
  };

  // 防抖：避免每次按键都深拷贝+写库
  const undoDebounceRef = useRef<ReturnType<typeof setTimeout>>();
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout>>();
  const pendingSaveRef = useRef<GameData | null>(null);

  const updateData = useCallback((partial: Partial<GameData>) => {
    setData(prev => {
      if (!prev) return prev;
      // undo 快照：连续输入时只记录第一次（500ms 内不再记录）
      if (!undoDebounceRef.current) {
        pushUndo(prev);
      }
      if (undoDebounceRef.current) clearTimeout(undoDebounceRef.current);
      undoDebounceRef.current = setTimeout(() => { undoDebounceRef.current = undefined; }, 500);

      const next = { ...prev, ...partial };
      // 保存防抖：2s 不输入后才写库
      pendingSaveRef.current = next;
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
      saveDebounceRef.current = setTimeout(() => {
        if (pendingSaveRef.current) {
          saveData(pidRef.current, pendingSaveRef.current).catch(err => {
            console.error('IndexedDB 保存失败:', err);
          });
          pendingSaveRef.current = null;
        }
      }, 2000);
      return next;
    });
  }, []);

  const handleSave = () => {
    if (!data) return;
    // 立即保存，清除防抖
    if (saveDebounceRef.current) { clearTimeout(saveDebounceRef.current); saveDebounceRef.current = undefined; }
    saveData(pidRef.current, data);
    pendingSaveRef.current = null;
    showToast('已保存');
  };

  const handleExport = () => {
    if (!data) return;
    const proj = projects.find(p => p.id === currentProjectId);
    // 全量清理：只保留有有效关联的数据
    const validEventIds = new Set(data.events.map(e => e.id));
    const validCharIds = new Set(data.characters.map(c => c.id));
    const validAssetIds = new Set(data.assets.map(a => a.id));
    const cleaned = {
      ...data,
      // 事件：过滤空名或无效ID
      events: data.events.filter(e => e.name && e.id),
      // 场景：只保留有sceneBlocks且属于有效事件的
      scenePrompts: (data.scenePrompts || []).filter(s =>
        validEventIds.has(s.eventId) &&
        s.sceneBlocks && s.sceneBlocks.some(b => (b.elements || []).length > 0)
      ),
      // 角色：只保留有效ID
      characters: data.characters.filter(c => c.name && c.id),
      // 素材：只保留有URL的有效素材
      assets: data.assets.filter(a => a.url && a.id),
    };
    downloadJSON(cleaned, proj?.name || 'project');
    showToast('JSON 已导出');
  };

  const handleImport = async () => {
    try {
      const imported = await uploadJSON();
      setData(imported);
      saveData(currentProjectId, imported);
      showToast('JSON 已导入');
    } catch (e) {
      showToast('导入失败');
    }
  };

  const handleCreateProject = async (name: string) => {
    const meta = await createProject(name);
    setProjects(await listProjects());
    setCurrentProjectId(meta.id);
    showToast(`项目「${name}」已创建`);
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProject(id);
    const remaining = await listProjects();
    setProjects(remaining);
    if (id === currentProjectId) {
      const next = remaining[0];
      if (next) setCurrentProjectId(next.id);
    }
    showToast('项目已删除');
  };

  const handleRenameProject = async (id: string, name: string) => {
    await renameProject(id, name);
    setProjects(await listProjects());
  };

  const handleSwitchProject = async (id: string) => {
    if (data) await saveData(currentProjectId, data);
    setCurrentProjectId(id);
  };

  const handleValidate = () => {
    if (!data) return;
    const errors = validateAll(data);
    setValidationErrors(errors);
    setShowValidation(true);
  };

  const handlePreviewFlow = (eventId: string) => {
    setFlowPreviewEventId(eventId);
  };

  const navigateToEvent = (eventId: string) => {
    setPage('events');
    // Could auto-select the event in EventManager
  };


  // Derived lists memoized (must be before any early return for consistent hook order)
  const pointList = useMemo(() => data?.points.map(p => ({ id: p.id, name: p.name, zoneId: p.zoneId })) ?? [], [data?.points]);
  const zoneList = useMemo(() => data?.zones.map(z => ({ id: z.id, name: z.name, areaId: z.areaId })) ?? [], [data?.zones]);
  const areaList = useMemo(() => data?.areas.map(a => ({ id: a.id, name: a.name })) ?? [], [data?.areas]);
  const charList = useMemo(() => data?.characters.map(c => ({ id: c.id, name: c.name })) ?? [], [data?.characters]);
  const eventList = useMemo(() => data?.events.map(e => ({ id: e.id, name: e.name, description: e.description, day: e.day, timeSlot: e.timeSlot, type: e.type, pointId: e.pointId, zoneId: e.zoneId })) ?? [], [data?.events]);
  const rewardList = useMemo(() => data?.rewards.map(r => ({ id: r.id, name: r.name })) ?? [], [data?.rewards]);
  const assetList = useMemo(() => data?.assets.map(a => ({ id: a.id, name: a.name })) ?? [], [data?.assets]);
  const sceneAssetsList = useMemo(() => data?.assets.map(a => ({ id: a.id, name: a.name, type: a.type, url: a.url })) ?? [], [data?.assets]);
  const aiContext = useMemo(() => data ? buildAIContext(data, page) : '', [data, page]);

  if (loading || !data) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted)', fontSize: 14 }}>加载中...</div>;
  }

  const renderPage = () => {
    switch (page) {
      case 'locations':
        return (
          <LocationManager
            areas={data.areas} zones={data.zones} points={data.points}
            onChangeAreas={as => updateData({ areas: as })}
            onChangeZones={zs => updateData({ zones: zs })}
            onChangePoints={ps => updateData({ points: ps })}
            assets={assetList}
          />
        );
      case 'schedule':
        return <ScheduleManager events={data.events} locations={pointList} onSelectEvent={navigateToEvent} />;
      case 'events':
        return (
          <EventManager
            events={data.events} onChange={evs => updateData({ events: evs })}
            locations={pointList} zones={zoneList} characters={charList} rewards={rewardList}
          />
        );
      case 'scenes':
        return (
          <SceneDirector
            scenes={data.scenePrompts || []}
            onChange={ss => updateData({ scenePrompts: ss })}
            events={eventList}
            assets={sceneAssetsList}
            characters={data.characters}
            dictionary={data.dictionary || []}
            locations={pointList}
            onPreviewFlow={handlePreviewFlow}
          />
        );
      case 'characters':
        return <CharacterManager characters={data.characters} onChange={chs => updateData({ characters: chs })} locations={pointList} events={eventList} />;
      case 'rewards':
        return <RewardManager rewards={data.rewards} onChange={rs => updateData({ rewards: rs })} events={eventList} />;
      case 'assets':
        return <AssetLibrary assets={data.assets} onChange={as => updateData({ assets: as })} />;
      case 'endings':
        return <EndingRules endingRules={data.endingRules} onChange={ers => updateData({ endingRules: ers })} events={eventList} />;
      case 'dictionary':
        return <DictionaryPage data={data} onChange={ds => updateData({ dictionary: ds })} />;
      default:
        return <div className="prop-empty">选择一个模块</div>;
    }
  };

  return (
    <>
      <TopBar
        projects={projects}
        currentProjectId={currentProjectId}
        onSwitchProject={handleSwitchProject}
        onCreateProject={handleCreateProject}
        onRenameProject={handleRenameProject}
        onDeleteProject={handleDeleteProject}
        onSave={handleSave}
        onExport={handleExport}
        onImport={handleImport}
        onValidate={handleValidate}
        errorCount={validationErrors.length}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenSnapshots={() => setShowSnapshots(true)}
      />
      <div className="app-body">
        <SideNav active={page} onSelect={setPage} />
        <ErrorBoundary>
          {renderPage()}
        </ErrorBoundary>
      </div>

      {/* Validation Errors Modal */}
      {showValidation && (
        <div className="modal-overlay" onClick={() => setShowValidation(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
            <div style={{ padding: 16, borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ color: 'var(--title)' }}>
                {validationErrors.length === 0 ? '✅ 未发现问题' : `🔍 检查结果：${validationErrors.length} 个问题`}
              </h3>
            </div>
            <div style={{ padding: 16, maxHeight: 400, overflowY: 'auto' }}>
              {validationErrors.length === 0 ? (
                <p style={{ color: 'var(--muted)', textAlign: 'center', padding: 20 }}>所有数据检查通过！</p>
              ) : (
                validationErrors.map((err, i) => (
                  <div key={i} className={`validation-issue ${err.type}`}>
                    <span>{err.type === 'error' ? '❌' : '⚠️'}</span>
                    <div>
                      <span style={{ fontWeight: 600, fontSize: 10, textTransform: 'uppercase' }}>[{err.category}]</span>
                      <span style={{ marginLeft: 6 }}>{err.message}</span>
                      {err.ids.length > 0 && (
                        <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>
                          ID: {err.ids.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowValidation(false)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      {/* Scene Flow Preview */}
      {flowPreviewEventId && (
        <div className="modal-overlay" onClick={() => setFlowPreviewEventId(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 800 }}>
            <div style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ color: 'var(--title)', fontSize: 15 }}>
                🎬 场景流程 — {data.events.find(e => e.id === flowPreviewEventId)?.name || flowPreviewEventId}
              </h3>
            </div>
            <div style={{ padding: 20, maxHeight: 500, overflowY: 'auto' }}>
              {(data.scenePrompts || [])
                .filter(s => s.eventId === flowPreviewEventId)
                .sort((a, b) => a.order - b.order)
                .map((s, idx, arr) => {
                  const bg = data.assets.find(a => a.id === s.backgroundAssetId);
                  const chars = (s.characterAssetIds || [])
                    .map(id => data.assets.find(a => a.id === id)?.name).filter(Boolean);
                  const next = s.defaultNextSceneId
                    ? (data.scenePrompts || []).find(x => x.id === s.defaultNextSceneId)
                    : null;
                  return (
                    <div key={s.id} style={{ marginBottom: 16 }}>
                      {/* Scene card */}
                      <div style={{
                        border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden',
                        background: '#fff', boxShadow: 'var(--shadow)',
                      }}>
                        <div style={{
                          height: 80, background: bg?.url ? `url(${bg.url}) center/cover` : '#FFD1E3',
                          display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
                          padding: '4px 10px',
                        }}>
                          <span style={{ background: 'rgba(0,0,0,0.5)', color: '#fff', padding: '2px 8px', borderRadius: 99, fontSize: 11 }}>
                            {s.name}
                          </span>
                          <span style={{ background: 'rgba(255,255,255,0.9)', color: 'var(--pink)', padding: '2px 8px', borderRadius: 99, fontSize: 10 }}>
                            {s.mood}
                          </span>
                        </div>
                        <div style={{ padding: 10 }}>
                          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
                            {chars.length > 0 && (
                              <span style={{ fontSize: 11, color: 'var(--muted)' }}>👤 {chars.join(', ')}</span>
                            )}
                          </div>
                          {s.narrationZh && (
                            <p style={{ fontSize: 11, color: 'var(--text)', fontStyle: 'italic', marginBottom: 4 }}>
                              " {s.narrationZh.slice(0, 80)}{s.narrationZh.length > 80 ? '…' : ''} "
                            </p>
                          )}
                          {s.aiPrompt && (
                            <p style={{ fontSize: 10, color: 'var(--clr-pos)', background: '#F5F3FF', padding: '4px 8px', borderRadius: 4, marginBottom: 4 }}>
                              🤖 {s.aiPrompt.slice(0, 100)}{s.aiPrompt.length > 100 ? '…' : ''}
                            </p>
                          )}
                          {s.branches.length > 0 && (
                            <div style={{ marginTop: 6 }}>
                              {s.branches.map(b => (
                                <span key={b.id} className="tag blue" style={{ fontSize: 9, marginRight: 4, marginBottom: 2 }}>
                                  ↪ {b.condition} → {(data.scenePrompts || []).find(x => x.id === b.nextSceneId)?.name || b.nextSceneId}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Arrow to next */}
                      {idx < arr.length - 1 && (
                        <div style={{ textAlign: 'center', padding: '6px 0', color: 'var(--pink)', fontSize: 18 }}>↓</div>
                      )}
                      {s.defaultNextSceneId && next && !arr.includes(next) && (
                        <div style={{ textAlign: 'center', padding: '6px 0', color: 'var(--clr-pos)', fontSize: 13 }}>
                          → 下一事件场景：{next.name}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
            <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', textAlign: 'right' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setFlowPreviewEventId(null)}>关闭</button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot Panel */}
      {showSnapshots && (
        <SnapshotPanel
          projectId={currentProjectId}
          data={data!}
          onLoad={(d) => { setData(d); saveData(currentProjectId, d); undoStack.current = []; redoStack.current = []; setCanUndo(false); setCanRedo(false); showToast('版本已加载'); }}
          onClose={() => setShowSnapshots(false)}
        />
      )}

      {/* Toast */}
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
      <AiChat context={aiContext} />
    </>
  );
};
