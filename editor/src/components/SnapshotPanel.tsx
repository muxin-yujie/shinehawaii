import React, { useState, useEffect } from 'react';
import { GameData } from '../data/types';
import { saveSnapshot, loadSnapshot, listSnapshots, deleteSnapshot, SnapshotMeta } from '../data/storage';

interface Props {
  projectId: string;
  data: GameData;
  onLoad: (data: GameData) => void;
  onClose: () => void;
}

export const SnapshotPanel: React.FC<Props> = ({ projectId, data, onLoad, onClose }) => {
  const [snapshots, setSnapshots] = useState<SnapshotMeta[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    const list = await listSnapshots(projectId);
    setSnapshots(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  };

  useEffect(() => { refresh(); }, [projectId]);

  const handleSave = async () => {
    const n = name.trim();
    if (!n) return;
    setLoading(true);
    await saveSnapshot(projectId, n, data);
    setName('');
    await refresh();
    setLoading(false);
  };

  const handleLoad = async (id: string) => {
    if (!confirm('加载此版本将覆盖当前数据，确定？')) return;
    setLoading(true);
    const d = await loadSnapshot(id);
    if (d) onLoad(d);
    setLoading(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('删除此快照？')) return;
    await deleteSnapshot(id);
    await refresh();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ color: 'var(--title)', fontSize: 15 }}>📋 版本快照</h3>
        </div>

        <div style={{ padding: 16 }}>
          {/* Save */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSave(); }}
              placeholder="版本名称（如：定稿 v1）"
              style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
            <button className="btn btn-pri btn-sm" onClick={handleSave} disabled={loading || !name.trim()}>
              保存当前
            </button>
          </div>

          {/* List */}
          {snapshots.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 12, padding: 20 }}>
              暂无快照。保存一个版本，随时可以恢复到此刻的状态。
            </p>
          ) : (
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {snapshots.map(s => (
                <div key={s.id} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 10px', borderRadius: 8,
                  border: '1px solid var(--border)', marginBottom: 6,
                  background: '#fff',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--title)' }}>{s.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--muted)' }}>
                      {new Date(s.createdAt).toLocaleString('zh-CN')}
                    </div>
                  </div>
                  <button className="btn btn-pri btn-xs" onClick={() => handleLoad(s.id)} disabled={loading}>
                    加载
                  </button>
                  <button className="btn btn-sm btn-danger" style={{ padding: '2px 6px', fontSize: 10 }}
                    onClick={() => handleDelete(s.id)} disabled={loading}>
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', textAlign: 'right' }}>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
};
