import React, { useState, useEffect } from 'react';
import { ProjectMeta } from '../data/storage';
import { getApiConfig, saveApiConfig, ApiConfig } from '../data/ai-generate';

interface TopBarProps {
  projects: ProjectMeta[];
  currentProjectId: string;
  onSwitchProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onRenameProject: (id: string, name: string) => void;
  onDeleteProject: (id: string) => void;
  onSave: () => void;
  onExport: () => void;
  onImport: () => void;
  onValidate: () => void;
  errorCount: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSnapshots: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projects, currentProjectId, onSwitchProject, onCreateProject, onRenameProject, onDeleteProject,
  onSave, onExport, onImport, onValidate, errorCount,
  canUndo, canRedo, onUndo, onRedo, onOpenSnapshots,
}) => {
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [showApiSettings, setShowApiSettings] = useState(false);
  const [apiCfg, setApiCfg] = useState<ApiConfig>(() => getApiConfig() || { endpoint: 'https://api.openai.com/v1/chat/completions', apiKey: '', model: 'gpt-4o' });

  const currentProject = projects.find(p => p.id === currentProjectId);

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    onCreateProject(name);
    setNewName('');
    setShowProjectMenu(false);
  };

  const handleRename = (id: string) => {
    const name = editName.trim();
    if (!name) return;
    onRenameProject(id, name);
    setEditingId(null);
    setEditName('');
  };

  return (
    <header className="topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="topbar-brand">language tour editor</span>

        {/* Project selector */}
        <div style={{ position: 'relative' }}>
          <button className="btn btn-ghost btn-sm"
            onClick={() => setShowProjectMenu(!showProjectMenu)}
            style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            📁 {currentProject?.name || '选择项目'} ▾
          </button>

          {showProjectMenu && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, zIndex: 200,
              background: '#fff', borderRadius: 10, boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
              border: '1px solid var(--border)', minWidth: 240, padding: 8, marginTop: 4,
            }}
            onClick={e => e.stopPropagation()}>
              {projects.map(p => (
                <div key={p.id} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px',
                  borderRadius: 6, cursor: 'pointer',
                  background: p.id === currentProjectId ? '#FFE8F0' : 'transparent',
                }}
                onClick={() => { onSwitchProject(p.id); setShowProjectMenu(false); }}>
                  {editingId === p.id ? (
                    <div style={{ display: 'flex', gap: 4, flex: 1 }}>
                      <input value={editName} onChange={e => setEditName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleRename(p.id); if (e.key === 'Escape') setEditingId(null); }}
                        style={{ flex: 1, padding: '2px 6px', border: '1px solid var(--pink)', borderRadius: 4, fontSize: 12 }} />
                      <button className="btn btn-xs btn-pri" onClick={() => handleRename(p.id)}>✓</button>
                    </div>
                  ) : (
                    <>
                      <span style={{ flex: 1, fontSize: 12, fontWeight: p.id === currentProjectId ? 700 : 400 }}>
                        {p.name}
                      </span>
                      <span style={{ fontSize: 9, color: 'var(--muted)' }}>{p.createdAt.slice(0, 10)}</span>
                      <button className="btn btn-xs btn-ghost" style={{ padding: '0 4px', fontSize: 10 }}
                        onClick={e => { e.stopPropagation(); setEditingId(p.id); setEditName(p.name); }}
                        title="重命名">✏️</button>
                      {projects.length > 1 && (
                        <button className="btn btn-xs btn-danger" style={{ padding: '0 4px', fontSize: 10 }}
                          onClick={e => { e.stopPropagation(); if (confirm(`删除项目「${p.name}」？数据无法恢复！`)) onDeleteProject(p.id); }}
                          title="删除">×</button>
                      )}
                    </>
                  )}
                </div>
              ))}

              <div style={{ borderTop: '1px solid var(--border)', marginTop: 6, paddingTop: 6, display: 'flex', gap: 4 }}>
                <input value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
                  placeholder="新建项目名称..."
                  style={{ flex: 1, padding: '4px 8px', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }} />
                <button className="btn btn-pri btn-xs" onClick={handleCreate}>+ 新建</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Close overlay when clicking outside */}
      {showProjectMenu && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 199 }} onClick={() => setShowProjectMenu(false)} />
      )}

      <div className="topbar-actions">
        <button className="btn btn-ghost btn-sm" onClick={onUndo} disabled={!canUndo} title="撤销 (Ctrl+Z)" style={{ opacity: canUndo ? 1 : 0.35 }}>↩</button>
        <button className="btn btn-ghost btn-sm" onClick={onRedo} disabled={!canRedo} title="重做 (Ctrl+Shift+Z)" style={{ opacity: canRedo ? 1 : 0.35 }}>↪</button>
        <button className="btn btn-ghost btn-sm" onClick={onOpenSnapshots} title="版本快照">📋</button>
        <button className="btn btn-pri" onClick={onSave}>保存</button>
        <button className="btn btn-ghost" onClick={onValidate}>
          检查错误{errorCount > 0 ? ` (${errorCount})` : ''}
        </button>
        <button className="btn btn-ghost" onClick={onImport}>导入 JSON</button>
        <button className="btn btn-ghost" onClick={onExport}>导出 JSON</button>
        <button className="btn btn-ghost" onClick={() => setShowApiSettings(true)} title="AI 设置">⚙️ API</button>
      </div>

      {/* API 设置弹窗 */}
      {showApiSettings && (
        <div className="modal-overlay" onClick={() => setShowApiSettings(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ color: 'var(--title)', fontSize: 15 }}>🤖 AI 生成设置</h3>
            </div>
            <div style={{ padding: 16 }}>
              <div className="fg"><label>API 地址</label>
                <input value={apiCfg.endpoint} onChange={e => setApiCfg({ ...apiCfg, endpoint: e.target.value })}
                  placeholder="https://api.openai.com/v1/chat/completions" />
              </div>
              <div className="fg"><label>API Key</label>
                <input type="password" value={apiCfg.apiKey} onChange={e => setApiCfg({ ...apiCfg, apiKey: e.target.value })}
                  placeholder="sk-..." />
              </div>
              <div className="fg"><label>对话模型</label>
                <input value={apiCfg.model} onChange={e => setApiCfg({ ...apiCfg, model: e.target.value })}
                  placeholder="gpt-4o / claude-sonnet-4-6 / deepseek-chat" />
              </div>
              <div className="fg"><label>意图规划模型（可选，用更强的模型做"导演"）</label>
                <input value={apiCfg.planningModel || ''} onChange={e => setApiCfg({ ...apiCfg, planningModel: e.target.value || undefined })}
                  placeholder="不填则用对话模型 · 推荐用最强模型，只规划不演戏" />
              </div>
              <div className="fg"><label>翻译模型（可选，用更快的小模型）</label>
                <input value={apiCfg.translationModel || ''} onChange={e => setApiCfg({ ...apiCfg, translationModel: e.target.value || undefined })}
                  placeholder="不填则用对话模型 · 推荐 gpt-4o-mini 等小模型" />
              </div>
              <p style={{ fontSize: 10, color: 'var(--muted)', marginTop: 8 }}>
                支持任何兼容 OpenAI 格式的 API。Key 仅存本地浏览器，不上传。
              </p>
            </div>
            <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowApiSettings(false)}>取消</button>
              <button className="btn btn-pri btn-sm" onClick={() => { saveApiConfig(apiCfg); setShowApiSettings(false); }}>保存</button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
