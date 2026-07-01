import React, { useState, useRef } from 'react';
import { Asset, AssetType } from '../data/types';
import { PropertyPanel } from '../components/PropertyPanel';
import { idGen } from './utils';

const ASSET_TYPES: { value: AssetType; label: string }[] = [
  { value: 'background', label: '背景图' },
  { value: 'cg', label: '事件CG' },
  { value: 'character', label: '角色立绘' },
  { value: 'sticker', label: '贴纸' },
  { value: 'souvenir', label: '纪念品' },
  { value: 'ui', label: 'UI 图标' },
  { value: 'music', label: '🎵 音乐' },
  { value: 'sfx', label: '🔊 音效' },
];

interface Props {
  assets: Asset[];
  onChange: (as: Asset[]) => void;
}

export const AssetLibrary = React.memo<Props>(({ assets, onChange }) => {
  const [selected, setSelected] = useState<Asset | null>(null);
  const [filterType, setFilterType] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadType, setUploadType] = useState<AssetType>('character');
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [removingBg, setRemovingBg] = useState(false);
  const [removeBgProgress, setRemoveBgProgress] = useState('');

  const handleRemoveBackground = async (asset: Asset) => {
    if (!asset.url) return;
    setRemovingBg(true);
    setRemoveBgProgress('抠图中...');
    try {
      const res = await fetch('/api/asset/remove-bg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: asset.url }),
      });
      if (!res.ok) {
        const { error } = await res.json();
        throw new Error(error || '请求失败');
      }
      const { url: savedUrl } = await res.json();
      update({ ...asset, url: savedUrl });
      setRemoveBgProgress('完成!');
    } catch (err: any) {
      setRemoveBgProgress('失败: ' + (err.message || '未知'));
    } finally {
      setRemovingBg(false);
    }
  };

  const filtered = filterType ? assets.filter(a => a.type === filterType) : assets;

  const update = (a: Asset) => {
    onChange(assets.map(x => x.id === a.id ? a : x));
    setSelected(a);
  };

  const add = () => {
    const na: Asset = { id: idGen('asset'), name: '新素材', type: 'background', url: '', description: '' };
    onChange([...assets, na]);
    setSelected(na);
  };

  const del = (id: string) => {
    if (confirm('删除此素材？')) {
      const asset = assets.find(a => a.id === id);
      if (asset?.url && asset.url.startsWith('/assets/')) {
        fetch('/api/asset/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: asset.url }),
        }).catch(() => {});
      }
      onChange(assets.filter(a => a.id !== id));
      if (selected?.id === id) setSelected(null);
    }
  };

  // 直接上传文件
  const handleUpload = (type: AssetType, targetId?: string) => {
    setUploadType(type);
    setUploadTargetId(targetId || null);
    fileRef.current?.click();
  };

  const [uploading, setUploading] = useState(false);

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      // read as data URL first, then POST to server to save to disk
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('读取文件失败'));
        reader.readAsDataURL(file);
      });
      const isAudio = uploadType === 'music' || uploadType === 'sfx';
      const res = await fetch('/api/asset/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name.replace(/\.[^.]+$/, ''), dataUrl }),
      });
      if (!res.ok) throw new Error('保存到磁盘失败');
      const { url: savedUrl } = await res.json();

      const targetId = uploadTargetId || (selected && !selected.url ? selected.id : null);
      if (targetId) {
        const target = assets.find(a => a.id === targetId);
        if (target) {
          // delete old file if it was a local asset
          if (target.url && target.url.startsWith('/assets/')) {
            fetch('/api/asset/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: target.url }),
            }).catch(() => {});
          }
          const updated = { ...target, url: savedUrl };
          onChange(assets.map(a => a.id === targetId ? updated : a));
          setSelected(updated);
        }
      } else {
        const na: Asset = { id: idGen('asset'), name: file.name.replace(/\.[^.]+$/, ''), type: uploadType, url: savedUrl, description: '' };
        onChange([...assets, na]);
        setSelected(na);
      }
      setUploadTargetId(null);
    } catch (err: any) {
      alert('上传失败: ' + (err.message || '未知错误'));
      setUploadTargetId(null);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const typeIcon = (t: string) => {
    const map: Record<string, string> = {
      background: '🖼️', character: '🧑', sticker: '🏷️', souvenir: '🎁', ui: '🔧', music: '🎵', sfx: '🔊',
    };
    return map[t] || '📄';
  };
  const isAudio = (a: Asset) => a.type === 'music' || a.type === 'sfx';

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div className="main-content">
        <div className="main-scroll">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ fontSize: 15, color: 'var(--title)' }}>素材库 ({filtered.length})</h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input ref={fileRef} type="file" accept={uploadType === 'music' || uploadType === 'sfx' ? 'audio/*,.flac,.mp3,.wav,.ogg,.aac,.m4a' : 'image/*'} style={{ display: 'none' }} onChange={handleFilePicked} />
              <button className="btn btn-pri btn-sm" onClick={() => handleUpload('character')} disabled={uploading}>{uploading ? '⏳ 上传中...' : '📷 上传立绘'}</button>
              <button className="btn btn-pri btn-sm" onClick={() => handleUpload('background')} disabled={uploading}>{uploading ? '⏳ 上传中...' : '🖼️ 上传背景'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => handleUpload('sticker')} disabled={uploading}>{uploading ? '⏳ 上传中...' : '🏷️ 上传贴纸'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => handleUpload('music')} disabled={uploading}>{uploading ? '⏳ 上传中...' : '🎵 上传音乐'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => handleUpload('sfx')} disabled={uploading}>{uploading ? '⏳ 上传中...' : '🔊 上传音效'}</button>
              <button className="btn btn-ghost btn-sm" onClick={add}>+ 手动添加</button>
            </div>
          </div>

          <div className="filter-bar">
            <button className={`btn btn-sm ${!filterType ? 'btn-pri' : 'btn-ghost'}`}
              onClick={() => setFilterType('')}>全部</button>
            {ASSET_TYPES.map(t => (
              <button key={t.value} className={`btn btn-sm ${filterType === t.value ? 'btn-pri' : 'btn-ghost'}`}
                onClick={() => setFilterType(t.value)}>{t.label}</button>
            ))}
          </div>

          <div className="asset-grid">
            {filtered.map(a => (
              <div key={a.id} className={`asset-card${selected?.id === a.id ? ' selected' : ''}`}
                onClick={() => setSelected(a)}>
                <div className="asset-card-img">
                  {a.url ? (isAudio(a) ? <span style={{fontSize:32}}>{typeIcon(a.type)}</span> : <img src={a.url} alt={a.name} />) : <span>{typeIcon(a.type)}</span>}
                </div>
                <div className="asset-card-body">
                  <h4>{a.name}</h4>
                  <span>{a.type} · {a.id}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <PropertyPanel title={selected ? `编辑：${selected.name}` : '素材属性'}>
        {selected && (
          <div>
            <div className="fg"><label>素材 ID</label><input value={selected.id} onChange={e => update({ ...selected, id: e.target.value })} /></div>
            <div className="fg"><label>名称</label><input value={selected.name} onChange={e => update({ ...selected, name: e.target.value })} /></div>
            <div className="fg"><label>类型</label>
              <select value={selected.type} onChange={e => update({ ...selected, type: e.target.value as AssetType })}>
                {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="fg"><label>图片 URL</label>
              <div style={{ display: 'flex', gap: 4 }}>
                <input value={selected.url} onChange={e => update({ ...selected, url: e.target.value })}
                  placeholder="../picture/xxx.png 或 data:..." style={{ flex: 1 }} />
              </div>
            </div>
            <div className="fg"><label>描述</label><textarea value={selected.description} onChange={e => update({ ...selected, description: e.target.value })} /></div>
            {selected.url ? (
              <div style={{ marginTop: 8, padding: 8, background: 'var(--clr-scene-bg)', borderRadius: 8, textAlign: 'center' }}>
                <img src={selected.url} alt={selected.name}
                  style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 6, objectFit: 'contain', cursor: 'pointer' }}
                  onClick={() => setPreviewImage(selected.url)}
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                <p style={{ fontSize: 10, color: 'var(--muted)', marginTop: 4 }}>预览</p>
                <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                  <button className="btn btn-ghost btn-xs" style={{ flex: 1 }} onClick={() => handleUpload(selected.type, selected.id)}>📷 重新上传</button>
                  {selected.type === 'character' && (
                    <button className="btn btn-ghost btn-xs" style={{ flex: 1, color: '#FF69B4', borderColor: '#FF69B4' }}
                      onClick={() => handleRemoveBackground(selected)}
                      disabled={removingBg}>
                      {removingBg ? `⏳ ${removeBgProgress}` : '✨ 抠图'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ marginTop: 8, padding: 16, background: '#FFF9FB', borderRadius: 8, textAlign: 'center' }}>
                <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>暂无图片</p>
                <button className="btn btn-pri btn-sm" onClick={() => handleUpload(selected.type)}>📷 上传图片</button>
              </div>
            )}
            {isAudio(selected) && selected.url && (
              <div style={{ marginTop: 8, padding: 12, background: '#FFF9FB', borderRadius: 8 }}>
                <p style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 4 }}>🔊 试听</p>
                <audio controls src={selected.url} style={{ width: '100%', height: 32 }} />
              </div>
            )}
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <button className="btn btn-danger btn-sm" style={{ width: '100%' }}
                onClick={() => del(selected.id)}>
                🗑 删除此素材
              </button>
            </div>
          </div>
        )}
      </PropertyPanel>

      {/* 图片大预览 */}
      {previewImage && (
        <div className="modal-overlay" onClick={() => setPreviewImage(null)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001 }}>
          <div style={{ maxWidth: '90vw', maxHeight: '90vh', position: 'relative' }} onClick={e => e.stopPropagation()}>
            <img src={previewImage} alt="预览" style={{ maxWidth: '90vw', maxHeight: '85vh', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.4)' }} />
            <button className="btn btn-ghost btn-sm" onClick={() => setPreviewImage(null)}
              style={{ position: 'absolute', top: -12, right: -12, borderRadius: '50%', width: 32, height: 32, background: '#fff', border: '1px solid var(--border)', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
          </div>
        </div>
      )}
    </div>
  );
});
