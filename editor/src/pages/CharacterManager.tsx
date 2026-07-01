import React, { useState } from 'react';
import { Character, CharacterInfoLayer } from '../data/types';
import { idGen } from './utils';

interface Props {
  characters: Character[];
  onChange: (chs: Character[]) => void;
  locations: { id: string; name: string }[];
  events: { id: string; name: string }[];
}

export const CharacterManager = React.memo<Props>(({ characters, onChange, locations, events }) => {
  const [editing, setEditing] = useState<Character | null>(null);

  const update = (ch: Character) => {
    onChange(characters.map(c => c.id === ch.id ? ch : c));
    setEditing(ch);
  };

  const add = () => {
    const nc: Character = {
      id: idGen('char'), name: '新角色', role: '',
      age: '', nationality: '', gender: '',
      firstMeetPointId: '', farewellPointId: '',
      portraitAssetId: '', infoLayers: [],
      background: '',
    };
    onChange([...characters, nc]);
    setEditing(nc);
  };

  const del = (id: string) => {
    if (confirm('删除此角色？')) { onChange(characters.filter(c => c.id !== id)); if (editing?.id === id) setEditing(null); }
  };

  const addLayer = () => {
    if (!editing) return;
    const nl: CharacterInfoLayer = { id: idGen('info'), title: '', unlockEventId: '', role: '', description: '', portraitAssetId: '' };
    update({ ...editing, infoLayers: [...editing.infoLayers, nl] });
  };

  const updateLayer = (idx: number, layer: CharacterInfoLayer) => {
    if (!editing) return;
    const layers = [...editing.infoLayers];
    layers[idx] = layer;
    update({ ...editing, infoLayers: layers });
  };

  const delLayer = (idx: number) => {
    if (!editing) return;
    update({ ...editing, infoLayers: editing.infoLayers.filter((_, i) => i !== idx) });
  };

  // ====== 编辑视图 ======
  if (editing) {
    const ch = editing;
    return (
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 24, background: '#f5f5f8' }}>
          <div style={{ maxWidth: 700, margin: '0 auto' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)} style={{ marginBottom: 16 }}>← 返回角色列表</button>

            <div style={{ display: 'flex', gap: 16, marginBottom: 20 }}>
              <div style={{ width: 120, height: 120, borderRadius: 12, background: '#FFD1E3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 48, flexShrink: 0 }}>
                {ch.portraitAssetId ? '🖼️' : '👤'}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display:'grid',gridTemplateColumns:'1fr 80px',gap:'0 8px' }}>
                  <div className="fg"><label>名称</label><input value={ch.name} onChange={e => update({ ...ch, name: e.target.value })} style={{ fontSize: 16, fontWeight: 700 }} /></div>
                  <div className="fg"><label>Emoji</label><input value={ch.emoji||''} onChange={e => update({ ...ch, emoji: e.target.value })} placeholder="🏄" style={{ fontSize:16,textAlign:'center' }} maxLength={4} /></div>
                </div>
                <div className="fg"><label>身份 / 职业</label><input value={ch.role} onChange={e => update({ ...ch, role: e.target.value })} placeholder="如：调酒师 · 冲浪教练" /></div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 12px' }}>
              <div className="fg"><label>性别</label>
                <select value={ch.gender || ''} onChange={e => update({ ...ch, gender: e.target.value })}>
                  <option value="">(未设)</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                  <option value="其他">其他</option>
                </select>
              </div>
              <div className="fg"><label>年龄</label>
                <input value={ch.age || ''} onChange={e => update({ ...ch, age: e.target.value })}
                  placeholder="如：24岁" />
              </div>
              <div className="fg"><label>国籍</label>
                <input value={ch.nationality || ''} onChange={e => update({ ...ch, nationality: e.target.value })}
                  placeholder="如：夏威夷本地" />
              </div>
            </div>

            <div className="fg"><label>TTS 语音</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <select value={ch.voice || ''} onChange={e => update({ ...ch, voice: e.target.value })}
                  style={{ flex: 1 }}>
                  <option value="">(自动 — 按性别选)</option>
                  <optgroup label="Dragon HD Flash（自动情绪，最自然）">
                    <option value="en-US-Jimmie:DragonHDFlashLatestNeural">Jimmie — 男声（推荐）</option>
                    <option value="en-US-Tyler:DragonHDFlashLatestNeural">Tyler — 男声</option>
                    <option value="en-US-Tiana:DragonHDFlashLatestNeural">Tiana — 女声（推荐）</option>
                  </optgroup>
                  <optgroup label="新一代男声">
                    <option value="en-US-AndrewMultilingualNeural">Andrew — 温暖自然</option>
                    <option value="en-US-BrianMultilingualNeural">Brian — 明亮清晰</option>
                    <option value="en-US-RyanMultilingualNeural">Ryan — 沉稳绅士</option>
                    <option value="en-US-DavisNeural">Davis — 温暖低沉</option>
                    <option value="en-US-SteffanNeural">Steffan — 阳光直率</option>
                  </optgroup>
                  <optgroup label="新一代女声">
                    <option value="en-US-AvaMultilingualNeural">Ava — 亲切自然</option>
                    <option value="en-US-JennyMultilingualNeural">Jenny — 活泼亲切</option>
                    <option value="en-US-EmmaNeural">Emma — 柔和温暖</option>
                  </optgroup>
                  <optgroup label="美式女声">
                    <option value="en-US-JennyNeural">Jenny — 活泼亲切</option>
                    <option value="en-US-AriaNeural">Aria — 自信明亮</option>
                    <option value="en-US-AnaNeural">Ana — 温柔童真</option>
                    <option value="en-US-MichelleNeural">Michelle — 成熟亲切</option>
                    <option value="en-US-SaraNeural">Sara — 自然温暖</option>
                    <option value="en-US-AmberNeural">Amber — 柔和内敛</option>
                    <option value="en-US-JaneNeural">Jane — 知性优雅</option>
                    <option value="en-US-NancyNeural">Nancy — 温柔甜美</option>
                    <option value="en-US-AshleyNeural">Ashley — 年轻活泼</option>
                    <option value="en-US-CoraNeural">Cora — 沉稳知性</option>
                    <option value="en-US-ElizabethNeural">Elizabeth — 端庄典雅</option>
                    <option value="en-US-MonicaNeural">Monica — 热情阳光</option>
                  </optgroup>
                  <optgroup label="美式男声">
                    <option value="en-US-GuyNeural">Guy — 沉稳自然</option>
                    <option value="en-US-DavisNeural">Davis — 温暖低沉</option>
                    <option value="en-US-BrandonNeural">Brandon — 年轻活力</option>
                    <option value="en-US-ChristopherNeural">Christopher — 可靠真诚</option>
                    <option value="en-US-EricNeural">Eric — 理性清晰</option>
                    <option value="en-US-JacobNeural">Jacob — 温和亲切</option>
                    <option value="en-US-RogerNeural">Roger — 成熟稳重</option>
                    <option value="en-US-SteffanNeural">Steffan — 阳光直率</option>
                    <option value="en-US-TonyNeural">Tony — 磁性深沉</option>
                  </optgroup>
                </select>
                <button className="btn btn-ghost btn-sm" style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  onClick={async () => {
                    const voice = ch.voice || (ch.gender === '男' ? 'en-US-GuyNeural' : 'en-US-JennyNeural');
                    try {
                      const r = await fetch('http://localhost:3000/api/tts', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text: 'Aloha! Welcome to Hawaii. The waves are perfect today.', voice }),
                      });
                      if (!r.ok) { alert(`TTS 失败: ${r.status}`); return; }
                      const blob = await r.blob();
                      const a = new Audio(URL.createObjectURL(blob));
                      a.onended = () => URL.revokeObjectURL(a.src);
                      a.play();
                    } catch (err: any) {
                      alert(`TTS 请求失败: ${err.message}`);
                    }
                  }}
                >▶ 试听</button>
              </div>
            </div>

            <div className="fg"><label>性格</label>
              <input value={ch.personality || ''} onChange={e => update({ ...ch, personality: e.target.value })}
                placeholder="如：开朗但有点害羞，爱笑但不善言辞" />
            </div>
            <div className="fg"><label>说话风格</label>
              <input value={ch.speaking || ''} onChange={e => update({ ...ch, speaking: e.target.value })}
                placeholder="如：casual, uses Hawaiian slang, warm and gentle tone" />
            </div>
            <div className="fg"><label>对话示例（展示语气和节奏，不需要多，3-4轮足够）</label>
              <textarea value={ch.exampleDialogue || ''} onChange={e => update({ ...ch, exampleDialogue: e.target.value })}
                placeholder={`玩家: Hi! Are you the surf instructor?\nKoa: *looks up from waxing a board* That's me. You must be the one Lani told me about.\n玩家: Yeah! I've never surfed before.\nKoa: *grins* Don't worry. Waikiki waves are gentle today. You'll be standing up before you know it.`}
                style={{ minHeight: 100, fontFamily: 'monospace', fontSize: 12 }} />
            </div>

            <div className="fg"><label>背景故事</label>
              <textarea value={ch.background || ''} onChange={e => update({ ...ch, background: e.target.value })}
                placeholder="人物背景、经历、秘密。AI 会根据这些来扮演角色。越详细越好。" style={{ minHeight: 100 }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px', marginTop: 8 }}>
              <div className="fg"><label>初次见面地点</label>
                <select value={ch.firstMeetPointId} onChange={e => update({ ...ch, firstMeetPointId: e.target.value })}>
                  <option value="">(未设定)</option>
                  {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="fg"><label>告别地点</label>
                <select value={ch.farewellPointId} onChange={e => update({ ...ch, farewellPointId: e.target.value })}>
                  <option value="">(未设定)</option>
                  {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
            </div>

            <div className="fg"><label>立绘素材 ID</label>
              <input value={ch.portraitAssetId} onChange={e => update({ ...ch, portraitAssetId: e.target.value })} placeholder="素材库中立绘的 ID" />
            </div>

            {/* 信息层 */}
            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '2px solid #eee' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: '#333' }}>🔓 信息层（渐进解锁）</span>
                <button className="btn btn-ghost btn-sm" onClick={addLayer}>+ 添加信息层</button>
              </div>
              <p style={{ fontSize: 11, color: '#999', marginBottom: 12 }}>
                每层信息绑定一个事件。事件触发后，角色的身份、描述、立绘自动更新为该层内容。用于实现"初见 → 隐藏身份 → 真实身份"的渐进揭露。
              </p>
              {ch.infoLayers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 20, color: '#999', fontSize: 12 }}>暂无信息层。角色身份始终不变时无需添加。</div>
              ) : (
                ch.infoLayers.map((layer, idx) => (
                  <div key={layer.id} style={{ padding: 12, marginBottom: 8, border: '1px solid #e0e0e0', borderRadius: 10, background: '#fff' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontWeight: 600, fontSize: 12, color: '#333' }}>第 {idx + 1} 层</span>
                      <button onClick={() => delLayer(idx)} style={{ border: 0, background: 'none', cursor: 'pointer', fontSize: 12, color: '#E53935' }}>× 删除</button>
                    </div>
                    <div className="fg"><label>标题</label>
                      <input value={layer.title} onChange={e => updateLayer(idx, { ...layer, title: e.target.value })} placeholder="如：隐藏身份" />
                    </div>
                    <div className="fg"><label>解锁事件</label>
                      <select value={layer.unlockEventId} onChange={e => updateLayer(idx, { ...layer, unlockEventId: e.target.value })}>
                        <option value="">(选择事件)</option>
                        {events.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
                      </select>
                    </div>
                    <div className="fg"><label>解锁后的身份</label>
                      <input value={layer.role} onChange={e => updateLayer(idx, { ...layer, role: e.target.value })} placeholder="如：前京都大学交换生" />
                    </div>
                    <div className="fg"><label>解锁后的描述</label>
                      <textarea value={layer.description} onChange={e => updateLayer(idx, { ...layer, description: e.target.value })} placeholder="揭露后的新描述…" style={{ minHeight: 40 }} />
                    </div>
                    <div className="fg"><label>解锁后的立绘</label>
                      <input value={layer.portraitAssetId} onChange={e => updateLayer(idx, { ...layer, portraitAssetId: e.target.value })} placeholder="素材 ID" />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ marginTop: 20, paddingTop: 16, borderTop: '2px solid #eee' }}>
              <button onClick={() => { del(ch.id); setEditing(null); }} style={{ padding: '8px 16px', border: '1px solid #E53935', borderRadius: 6, background: '#fff', color: '#E53935', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>🗑 删除此角色</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ====== 角色列表 ======
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, color: '#333' }}>👤 角色管理 ({characters.length})</h3>
        <button className="btn btn-pri btn-sm" onClick={add}>+ 新建角色</button>
      </div>

      {characters.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#999' }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>👤</div>
          <p>还没有角色，点击"+ 新建角色"开始</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
          {characters.map(ch => (
            <div key={ch.id} onClick={() => setEditing(ch)} style={{
              borderRadius: 12, overflow: 'hidden', cursor: 'pointer',
              border: '1px solid #e0e0e0', background: '#fff',
              boxShadow: '0 1px 4px rgba(0,0,0,.05)', transition: 'box-shadow .15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 6px 20px rgba(255,105,180,.15)')}
            onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,.05)')}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14 }}>
                <div style={{ width: 56, height: 56, borderRadius: 12, background: '#FFD1E3', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, flexShrink: 0 }}>
                  {ch.emoji || '👤'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#333', marginBottom: 2 }}>{ch.name}</div>
                  <div style={{ fontSize: 11, color: '#999' }}>{ch.role || '未设定身份'}</div>
                  <div style={{ fontSize: 10, color: '#aaa', marginTop: 1 }}>
                    {[ch.gender, ch.nationality, ch.age ? `${ch.age}` : ''].filter(Boolean).join(' · ') || ''}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4, padding: '0 14px 10px' }}>
                {ch.background && (
                  <span style={{ fontSize: 9, background: 'var(--clr-scene-bg)', color: '#E91E8A', padding: '1px 6px', borderRadius: 99, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.background.slice(0, 30)}{ch.background.length > 30 ? '…' : ''}</span>
                )}
                {ch.infoLayers.length > 0 && <span style={{ fontSize: 9, background: 'var(--clr-pos-bg)', color: 'var(--clr-pos)', padding: '1px 6px', borderRadius: 99 }}>{ch.infoLayers.length} 层信息</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
