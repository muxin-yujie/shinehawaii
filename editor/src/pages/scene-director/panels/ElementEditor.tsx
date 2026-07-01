// scene-director/panels/ElementEditor.tsx
// 从 SceneDirector.tsx 右栏三元的 editingElem 分支 (原 1411–1772 的 (() => {...})()) 抽出。
// body(const el / const et / return JSX,原 1412–1771)字节照搬。这是按元素类型编辑的大表单。
// editingElem/activeBlock/updateElement 等用 prop 喂入(updateElement 用了 55×,是主力 mutation)。
// ⚠️ import 路径按你的层级调整。
import React, { useState } from 'react';
import type { Character, ScenePrompt, SceneBlock, SceneElement, ElementType, RewardSubType } from '../../../data/types';
import { createAiNpcConfig } from '../../../data/types';
import { generateNpcReply, generateMonologue, generateNarrationAi } from '../../../data/ai-generate';
import { ELEMENT_TYPES, REWARD_TYPES } from '../model/constants';
import { idGen } from '../../utils';
import { AutoPlayPanel, getAutoplaySession } from '../../autoplay/AutoPlayPanel';

export const ElementEditor: React.FC<{
  editingElem: SceneElement;
  activeBlock: SceneBlock | null;
  updateElement: (e: SceneElement) => void;
  setEditingElemId: (v: string | null) => void;
  setShowStateMachineModal: React.Dispatch<React.SetStateAction<boolean>>;
  delElement: (id: string) => void;
  selectedScene: ScenePrompt | null;
  sceneBlocks: SceneBlock[];
  characters: Character[];
  assets: { id: string; name: string; type: string; url: string }[];
  events: { id: string; name: string; description?: string; day?: string; timeSlot?: string; type?: string; pointId?: string; zoneId?: string }[];
}> = (props) => {
  const {
    editingElem, activeBlock, updateElement, setEditingElemId, setShowStateMachineModal,
    delElement, selectedScene, sceneBlocks, characters, assets, events,
  } = props;
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showAutoPlay, setShowAutoPlay] = useState(false);
  const bgAssets = assets.filter(a => a.type === 'background' && a.url);
  const charAssets = assets.filter(a => a.type === 'character' && a.url);
  const roomVariables = (selectedScene?.rooms || []).flatMap((room: any) => room.variableDefinitions || []);
  const activeVariant = activeBlock?.positionVariantId
    ? (selectedScene?.variants || []).find((variant: any) => variant.id === activeBlock.positionVariantId)
    : null;
  const activePosition = activeVariant
    ? (selectedScene?.positions || []).find((position: any) => position.id === activeVariant.positionId)
    : null;
  const activeRoomId = activePosition?.roomId || null;
  const choiceBlockTargets = activeBlock?.positionVariantId
    ? sceneBlocks
        .filter((block) => {
          if (block.id === activeBlock.id || !block.positionVariantId) return false;
          const variant = (selectedScene?.variants || []).find((item: any) => item.id === block.positionVariantId);
          const position = variant
            ? (selectedScene?.positions || []).find((item: any) => item.id === variant.positionId)
            : null;
          return position?.roomId === activeRoomId;
        })
        .map((block) => ({ value: `block:${block.id}`, label: block.scene_name || block.scene_id || block.id }))
    : sceneBlocks
        .filter((block) => !block.positionVariantId && block.id !== activeBlock?.id)
        .map((block) => ({ value: `block:${block.id}`, label: block.scene_name || block.scene_id || block.id }));
  const choiceRoomTargets = activeBlock?.positionVariantId
    ? []
    : (selectedScene?.rooms || []).map((room: any) => ({ value: `room:${room.id}`, label: room.name || room.id }));
  const el = editingElem;
  const et = ELEMENT_TYPES.find(t => t.type === el.type);
            return (
              <div style={{ padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>{et?.icon} {el.element_name || et?.label}</span>
                  <button onClick={() => setEditingElemId(null)} style={{ border:0,background:'none',cursor:'pointer',fontSize:14,color:'#999' }}>✕</button>
                </div>
                <div className="fg"><label>标识</label><input value={el.element_id} onChange={e => updateElement({...el, element_id: e.target.value})} /></div>
                <div className="fg"><label>名称</label><input value={el.element_name} onChange={e => updateElement({...el, element_name: e.target.value})} /></div>
                <div className="fg"><label>类型</label>
                  <select value={el.type} onChange={e => updateElement({...el, type: e.target.value as ElementType})}>
                    {ELEMENT_TYPES.map(et => <option key={et.type} value={et.type}>{et.icon} {et.label}</option>)}
                  </select>
                </div>
                {/* 链式跳转 */}
                <div className="fg"><label>下一个元素</label>
                  <select value={el.next_element_id} onChange={e => updateElement({...el, next_element_id: e.target.value})}>
                    <option value="">(自动)</option>
                    {activeBlock?.elements.filter(x => x.id !== el.id).map(x => <option key={x.id} value={x.element_id}>{x.element_name||x.element_id}</option>)}
                  </select>
                </div>
                {/* dialogue 不需要 ai_prompt — 状态机管 */}
                {el.type !== 'dialogue' && (
                  <div className="fg"><label>🤖 AI Prompt</label>
                    <textarea value={el.ai_prompt||''} onChange={e => updateElement({...el, ai_prompt: e.target.value})}
                      placeholder={el.type==='narration'?'旁白渲染指令…':el.type==='monologue'?'独白内容指令…':'选项说明…'}
                      style={{ minHeight: 60 }} />
                  </div>
                )}

                {/* narration / monologue */}
                {(el.type === 'narration' || el.type === 'monologue') && (
                  <>
                    <div className="fg"><label>生成方式</label>
                      <select value={el.generateMode||'preset'} onChange={e => updateElement({...el, generateMode: e.target.value as 'preset'|'ai'})}>
                        <option value="preset">📝 预设文本</option>
                        <option value="ai">🤖 AI 生成</option>
                      </select>
                    </div>
                    {(el.generateMode||'preset') === 'preset' ? (
                      <>
                        <div className="fg"><label>英文</label><textarea value={el.textEn} onChange={e => updateElement({...el, textEn: e.target.value})} style={{ minHeight: 50 }} /></div>
                        <div className="fg"><label>中文</label><textarea value={el.textZh} onChange={e => updateElement({...el, textZh: e.target.value})} style={{ minHeight: 50 }} /></div>
                      </>
                    ) : (
                      <div>
                        <div className="fg"><label>AI 旁白 Prompt</label>
                          <textarea value={el.ai_prompt||''} onChange={e => updateElement({...el, ai_prompt: e.target.value})}
                            placeholder="告诉 AI 这段旁白的风格、内容和氛围…" style={{ minHeight: 60 }} />
                        </div>
                        <button onClick={async () => {
                          const cfg = (await import('../../../data/ai-generate')).getApiConfig();
                          if (!cfg) { alert('请先在顶栏 ⚙️ API 中配置 API Key'); return; }
                          setPreviewLoading(true);
                          try {
                            const res = await fetch(cfg.endpoint, {
                              method:'POST', headers:{'Content-Type':'application/json','Authorization':`Bearer ${cfg.apiKey}`},
                              body: JSON.stringify({ model:cfg.model, messages:[
                                {role:'system',content:'你是游戏场景旁白生成器。根据描述生成一段英文旁白和中文翻译。返回JSON: {"en":"...","zh":"..."}'},
                                {role:'user',content: el.ai_prompt}
                              ], temperature:0.8 }),
                            });
                            const data = await res.json();
                            const txt = data.choices?.[0]?.message?.content || '';
                            const m = txt.match(/\{[\s\S]*\}/);
                            if (m) { const j = JSON.parse(m[0]); updateElement({...el, textEn:j.en, textZh:j.zh}); }
                          } catch(e) { alert('AI 生成失败'); }
                          setPreviewLoading(false);
                        }} disabled={previewLoading} style={{ width:'100%',padding:'6px',borderRadius:6,border:'1px solid #A855F7',background:'#F5F3FF',color:'#7C3AED',cursor:'pointer',fontSize:11,fontWeight:600 }}>
                          {previewLoading ? '⏳ 生成中...' : '🤖 生成旁白文本'}
                        </button>
                        {el.textEn && <div style={{ marginTop:8,padding:8,background:'#f5f5f5',borderRadius:6,fontSize:10 }}>已生成：{el.textEn.slice(0,60)}…</div>}
                      </div>
                    )}
                  </>
                )}

                {/* system — 纯中文系统提示 */}
                {el.type === 'system' && (
                  <div className="fg">
                    <label>中文文本</label>
                    <textarea value={el.textZh} onChange={e => updateElement({...el, textZh: e.target.value})}
                      placeholder="系统提示、教程、玩法说明…" style={{ minHeight: 80 }} />
                  </div>
                )}

                {/* dialogue */}
                {el.type === 'dialogue' && (
                  <>
                    <div className="fg"><label>说话人</label>
                      <select value={el.speakerId} onChange={e => updateElement({...el, speakerId: e.target.value})}>
                        <option value="">(选择)</option>
                        {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    {/* 舞台覆盖 — 只在此元素生效，覆盖 block 默认值 */}
                    <div style={{ display:'flex',gap:6,marginBottom:4 }}>
                      <div className="fg" style={{ flex:1 }}>
                        <label>🖼️ 覆盖背景</label>
                        <select value={el.backgroundAssetId || ''} onChange={e => updateElement({...el, backgroundAssetId: e.target.value || undefined})}>
                          <option value="">继承 block</option>
                          {bgAssets.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                      </div>
                      <div className="fg" style={{ flex:1 }}>
                        <label>👤 覆盖角色</label>
                        <select value="" onChange={e => { if(e.target.value) updateElement({...el, characterAssetIds: [...(el.characterAssetIds||[]), e.target.value]}); }}
                          style={{ fontSize:10,padding:'2px 4px',border:'1px solid #e0e0e0',borderRadius:4 }}>
                          <option value="">+ 追加</option>
                          {charAssets.filter(a => !(el.characterAssetIds||[]).includes(a.id)).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                        <div style={{display:'flex',flexWrap:'wrap',gap:2,marginTop:2}}>
                          {(el.characterAssetIds||[]).map((cid, i) => {
                            const a = charAssets.find(x => x.id === cid);
                            return <span key={i} style={{fontSize:8,background:'#EDE9FE',padding:'1px 4px',borderRadius:99,display:'inline-flex',alignItems:'center',gap:2}}>
                              {a?.name||cid}
                              <button onClick={() => updateElement({...el, characterAssetIds: (el.characterAssetIds||[]).filter((_,j)=>j!==i)})} style={{border:0,background:'none',color:'#999',cursor:'pointer',fontSize:8,padding:0}}>×</button>
                            </span>;
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="fg"><label>对话背景 — 这段对话是关于什么的</label><textarea value={el.goal} onChange={e => updateElement({...el, goal: e.target.value})} placeholder="发生了什么、角色的动机、想达到什么目的…" style={{ minHeight: 50 }} /></div>
                    <div style={{ padding:10, borderRadius:8, border:'1px dashed #FFB347', background:'#FFFDF5', marginTop:4 }}>
                      <label style={{ fontSize:10, fontWeight:600, color:'#C08A2D' }}>🎬 定死开场白（可选，填了就不走 AI 直接说这句话）</label>
                      <input value={el.firstLineEn || ''} onChange={e => updateElement({...el, firstLineEn: e.target.value})} placeholder="英文第一句，如: Hey there! You look lost — need help finding something?" style={{ width:'100%', marginTop:4 }} />
                      <input value={el.firstLineZh || ''} onChange={e => updateElement({...el, firstLineZh: e.target.value})} placeholder="中文第一句（可选）" style={{ width:'100%', marginTop:4 }} />
                    </div>
                    <div style={{fontSize:11,color:'#aaa',padding:'4px 0'}}>💡 NPC 会自动先开口。如需定制开场白，在状态机第一个状态的"行为指令"中描述即可。</div>
                    <div className="fg"><label>氛围</label><input value={el.mood} onChange={e => updateElement({...el, mood: e.target.value})} /></div>
                    <div className="fg"><label>允许话题</label><input value={(el.allowed_topics||[]).join(', ')} onChange={e => updateElement({...el, allowed_topics: e.target.value.split(',').map(s=>s.trim()).filter(Boolean)})} /></div>
                    <div className="fg"><label>禁止话题</label><input value={(el.forbidden_topics||[]).join(', ')} onChange={e => updateElement({...el, forbidden_topics: e.target.value.split(',').map(s=>s.trim()).filter(Boolean)})} /></div>
                    <div className="fg"><label>每状态轮数（几轮后自动切下一状态）</label><input type="text" inputMode="numeric" value={el.min_turns} onChange={e => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) updateElement({...el, min_turns: v}); }} /></div>
                    <div className="fg"><label>总轮数上限（超了强制结束整段对话）</label><input type="text" inputMode="numeric" value={el.max_turns} onChange={e => { const v = parseInt(e.target.value, 10); if (!isNaN(v)) updateElement({...el, max_turns: v}); }} /></div>
                    <div className="fg"><label>场景对话示例（教 AI 这场对话的剧情走向和节奏）</label>
                      <textarea value={el.example_dialogue || ''} onChange={e => updateElement({...el, example_dialogue: e.target.value})}
                        placeholder={`玩家: Hi!\nKoa: *looks up* Aloha! You made it.\n玩家: Yeah, the sunset here is amazing.\nKoa: *smiles* Wait till you try my special cocktail.`}
                        style={{ minHeight: 80, fontFamily: 'monospace', fontSize: 11 }} />
                    </div>
                    <div className="fg">
                      <label>何时结束 — 告诉 AI 什么情况下应该加 [END] 结束本次会话</label>
                      <textarea value={el.completion_condition} onChange={e => updateElement({...el, completion_condition: e.target.value})}
                        placeholder="例如：玩家说了再见或类似告别的话后 / 这个话题聊完后自然地结束 / 玩家问完所有想问的问题后"
                        style={{ minHeight: 50 }} />
                    </div>
                    <div className="fg">
                      <label>停止关键词 — 逗号分隔，任一方说出即结束对话（byebye+无问号 始终生效）</label>
                      <input value={(el.stop_keywords||[]).join(', ')} onChange={e => updateElement({...el, stop_keywords: e.target.value.split(',').map(s=>s.trim()).filter(Boolean)})} placeholder="例如: 再见, 告辞, see you" />
                    </div>
                    {/* ── 显示条件 ── */}
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #E8E0D0' }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4 }}>
                        <span style={{ fontSize:10,fontWeight:600,color:'#B45309' }}>👁️ 显示条件 (showWhen)</span>
                        <label style={{ display:'flex',alignItems:'center',gap:4,fontSize:9,color:'#999',cursor:'pointer' }}>
                          <input type="checkbox" checked={!!el.showWhen} onChange={e => updateElement({...el, showWhen: e.target.checked ? [] : undefined})} />
                          启用
                        </label>
                      </div>
                      {el.showWhen && (
                        <div style={{ background:'#FFFDF5',borderRadius:6,padding:8 }}>
                          {(el.showWhen.length === 0) && <p style={{ fontSize:9,color:'#ccc',margin:'2px 0' }}>无条件 — 始终显示</p>}
                          {el.showWhen.map((cond, ci) => (
                            <div key={ci} style={{ display:'flex',gap:3,marginBottom:3,alignItems:'center' }}>
                              <select value={cond.source} onChange={e => { const next = [...el.showWhen!]; next[ci] = {...next[ci], source: 'room_variable' as const}; updateElement({...el, showWhen: next}); }} style={{ fontSize:9 }}>
                                <option value="variable">变量</option>
                              </select>
                              <select value={cond.key} onChange={e => { const next = [...el.showWhen!]; const newKey = e.target.value; const newVar = roomVariables.find((v: any) => v.key === newKey); let nextValue: any = cond.value; if (newVar?.type === 'boolean') nextValue = false; else if (newVar?.type === 'number') nextValue = 0; else if (newVar?.type === 'string') nextValue = ''; next[ci] = {...next[ci], key: newKey, value: nextValue}; updateElement({...el, showWhen: next}); }} style={{ flex:1,fontSize:9 }}>
                                <option value="">room_var</option>
                                {roomVariables.map((v: any) => (
                                  <option key={v.key} value={v.key}>{v.key}</option>
                                ))}
                              </select>
                              <select value={cond.operator} onChange={e => { const next = [...el.showWhen!]; next[ci] = {...next[ci], operator: e.target.value}; updateElement({...el, showWhen: next}); }} style={{ fontSize:9 }}>
                                <option value="equals">=</option>
                              </select>
                              <input value={String(cond.value)} onChange={e => { const next = [...el.showWhen!]; let v: any = e.target.value; if (v === 'true') v = true; else if (v === 'false') v = false; next[ci] = {...next[ci], value: v}; updateElement({...el, showWhen: next}); }} placeholder="值" style={{ width:70,fontSize:9 }} />
                              <button onClick={() => { const next = [...el.showWhen!]; next.splice(ci,1); updateElement({...el, showWhen: next.length ? next : undefined}); }} style={{ padding:'0 3px',fontSize:9,color:'#E53E3E',border:'none',background:'none',cursor:'pointer' }}>✕</button>
                            </div>
                          ))}
                          <button onClick={() => updateElement({...el, showWhen: [...(el.showWhen || []), { source: 'room_variable' as const, key: '', operator: 'equals', value: true }]})} style={{ padding:'2px 6px',fontSize:9,borderRadius:4,border:'1px solid #FCD34D',background:'#fff',color:'#B45309',cursor:'pointer' }}>+ 条件</button>
                        </div>
                      )}
                    </div>
                    {/* ── AI NPC 结构化输出 ── */}
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #E8E0F0' }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4 }}>
                        <span style={{ fontSize:10,fontWeight:600,color:'#7C3AED' }}>🤖 AI NPC 结构化输出</span>
                        <label style={{ display:'flex',alignItems:'center',gap:4,fontSize:9,color:'#999',cursor:'pointer' }}>
                          <input type="checkbox" checked={!!el.aiConfig} onChange={e => updateElement({...el, aiConfig: e.target.checked ? createAiNpcConfig() : undefined})} />
                          启用（输出 slots + action）
                        </label>
                      </div>
                      {el.aiConfig && (
                        <div style={{ background:'#F8F6FF',borderRadius:6,padding:8,marginTop:4 }}>
                          <div className="fg">
                            <label>NPC 已知事实 (knowledge)</label>
                            <textarea value={(el.aiConfig.knowledge||[]).join('\n')} onChange={e => updateElement({...el, aiConfig: {...el.aiConfig!, knowledge: e.target.value.split('\n').map(s=>s.trim()).filter(Boolean)}})} placeholder="一行一个事实" style={{ minHeight: 40, fontSize: 10 }} />
                          </div>
                          <div className="fg">
                            <label>NPC 明确不知道的事实 (unknownFacts)</label>
                            <textarea value={(el.aiConfig.unknownFacts||[]).join('\n')} onChange={e => updateElement({...el, aiConfig: {...el.aiConfig!, unknownFacts: e.target.value.split('\n').map(s=>s.trim()).filter(Boolean)}})} placeholder="一行一个，NPC 会诚实承认不知道" style={{ minHeight: 40, fontSize: 10 }} />
                          </div>
                          <div className="fg">
                            <label>禁止行为 (forbiddenBehaviors)</label>
                            <textarea value={(el.aiConfig.forbiddenBehaviors||[]).join('\n')} onChange={e => updateElement({...el, aiConfig: {...el.aiConfig!, forbiddenBehaviors: e.target.value.split('\n').map(s=>s.trim()).filter(Boolean)}})} placeholder="一行一个" style={{ minHeight: 40, fontSize: 10 }} />
                          </div>
                          <div className="fg">
                            <label>可提取 Slot 列表 (extractableSlots) — AI 会从玩家话语中提取这些信息</label>
                            <input value={(el.aiConfig.extractableSlots||[]).join(', ')} onChange={e => updateElement({...el, aiConfig: {...el.aiConfig!, extractableSlots: e.target.value.split(',').map(s=>s.trim()).filter(Boolean)}})} placeholder="color, sticker, drink" />
                          </div>
                          <div className="fg">
                            <label>允许提议的 Action ID (allowedActionIds) — 必须与下方 ActionRule.id 完全一致</label>
                            <input value={(el.aiConfig.allowedActionIds||[]).join(', ')} onChange={e => updateElement({...el, aiConfig: {...el.aiConfig!, allowedActionIds: e.target.value.split(',').map(s=>s.trim()).filter(Boolean)}})} placeholder="REVEAL_LADY_CLUE, GIVE_DRINK" />
                            <div style={{fontSize:9,color:'#999',marginTop:2}}>当前事件规则：{(selectedScene?.actionRules||[]).map(r => r.id).join(', ') || '（无）'}</div>
                          </div>
                          <div className="fg" style={{ marginTop: 8 }}>
                            <label style={{ fontWeight:600,color:'#7C3AED' }}>Action 触发提示 (actionHints)</label>
                            <div style={{fontSize:9,color:'#999',marginBottom:4}}>告诉 AI 什么时候提议哪个 action。不在此列表中的 action 不会被告知 AI。</div>
                            {(el.aiConfig.actionHints||[]).map((hint, hi) => (
                              <div key={hi} style={{ display:'flex',gap:4,marginBottom:4,alignItems:'center' }}>
                                <input value={hint.id} onChange={e => { const next = [...(el.aiConfig!.actionHints||[])]; next[hi] = {...next[hi], id: e.target.value}; updateElement({...el, aiConfig: {...el.aiConfig!, actionHints: next}}); }} placeholder="Action ID" style={{ flex:1,fontSize:10 }} />
                                <input value={hint.proposeWhen} onChange={e => { const next = [...(el.aiConfig!.actionHints||[])]; next[hi] = {...next[hi], proposeWhen: e.target.value}; updateElement({...el, aiConfig: {...el.aiConfig!, actionHints: next}}); }} placeholder="触发条件，如：玩家点了那杯粉色饮料" style={{ flex:2,fontSize:10 }} />
                                <button onClick={() => { const next = [...(el.aiConfig!.actionHints||[])]; next.splice(hi,1); updateElement({...el, aiConfig: {...el.aiConfig!, actionHints: next}}); }} style={{ padding:'0 4px',fontSize:9,color:'#E53E3E',border:'none',background:'none',cursor:'pointer' }}>✕</button>
                              </div>
                            ))}
                            <button onClick={() => updateElement({...el, aiConfig: {...el.aiConfig!, actionHints: [...(el.aiConfig!.actionHints||[]), { id: '', proposeWhen: '' }]}})} style={{ padding:'2px 8px',fontSize:9,borderRadius:4,border:'1px solid #DDD6FE',background:'#fff',color:'#7C3AED',cursor:'pointer' }}>+ 添加提示</button>
                          </div>
                        </div>
                      )}
                    </div>
                    {/* 对话状态机 */}
                    {/* 状态机 — 简洁概览 + 弹窗编辑 */}
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid #eee' }}>
                      <div style={{ display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4 }}>
                        <span style={{ fontSize:10,fontWeight:600,color:'#999' }}>🔄 对话状态机</span>
                      </div>
                      {(el.states||[]).length === 0 ? (
                        <p style={{ fontSize:9,color:'#ccc',margin:'4px 0' }}>暂无状态，AI自由发挥</p>
                      ) : (
                        <div style={{ display:'flex',flexWrap:'wrap',gap:4 }}>
                          {(el.states||[]).map((st, si) => (
                            <span key={si} style={{ fontSize:9,background:'#FFF0F5',color:'#E91E8A',padding:'2px 8px',borderRadius:99 }}>
                              {si+1}. {st.label||st.name||'未命名'}
                            </span>
                          ))}
                        </div>
                      )}
                      <button onClick={() => setShowStateMachineModal(true)}
                        style={{ width:'100%',marginTop:6,padding:'6px',borderRadius:6,border:'1px solid #FF69B4',background:'#fff',color:'#FF69B4',fontSize:11,cursor:'pointer',fontWeight:600 }}>
                        {(el.states||[]).length > 0 ? `编辑状态机 (${(el.states||[]).length}个状态)` : '创建状态机'}
                      </button>
                      <button onClick={() => setShowAutoPlay(true)}
                        style={{ width:'100%',marginTop:4,padding:'6px',borderRadius:6,border:'1px solid #7C3AED',background:'#fff',color:'#7C3AED',fontSize:11,cursor:'pointer',fontWeight:600 }}>
                        🤖 机器人试玩
                        {(getAutoplaySession()?.running) && <span style={{ marginLeft:4,fontSize:9,color:'#92400E' }}>⏳</span>}
                        {(!getAutoplaySession()?.running && getAutoplaySession()?.results?.length) && <span style={{ marginLeft:4,fontSize:9,color:'#16A34A' }}>✓{getAutoplaySession()!.results.length}</span>}
                      </button>
                    </div>
                  </>
                )}
                {showAutoPlay && (
                  <AutoPlayPanel
                    elem={editingElem!}
                    character={characters.find(c => c.id === editingElem?.speakerId) || null}
                    sceneContext={selectedScene ? [selectedScene.aiContext, selectedScene.aiPrompt].filter(Boolean).join('\n') : ''}
                    onClose={() => setShowAutoPlay(false)}
                  />
                )}
                {/* 后台运行/结果浮动提示（弹窗关闭时可见） */}
                {!showAutoPlay && getAutoplaySession() && getAutoplaySession()!.elemId === editingElem?.id && (
                  <div onClick={() => setShowAutoPlay(true)}
                    style={{ marginTop:4,padding:'6px 10px',borderRadius:6,cursor:'pointer',
                      background: getAutoplaySession()!.running ? '#FEF3C7' : '#F0FDF4',
                      border: getAutoplaySession()!.running ? '1px solid #FCD34D' : '1px solid #BBF7D0',
                      display:'flex',alignItems:'center',gap:6,fontSize:10 }}>
                    <span>{getAutoplaySession()!.running ? '⏳' : '✅'}</span>
                    <span style={{ color: getAutoplaySession()!.running ? '#92400E' : '#16A34A', fontWeight: 600 }}>
                      {getAutoplaySession()!.running
                        ? `后台运行中 ${getAutoplaySession()!.status}`
                        : `${getAutoplaySession()!.results.length} 局完成 — 点击查看`}
                    </span>
                  </div>
                )}

                {/* choice */}
                {el.type === 'choice' && (
                  <div>
                    <div style={{ display:'flex',justifyContent:'space-between',marginBottom:4,alignItems:'center' }}>
                      <span style={{ fontSize:10,fontWeight:600,color:'#999' }}>选项</span>
                      <button onClick={() => updateElement({...el, choiceOptions: [...(el.choiceOptions||[]), {id:idGen('ch'),text:''}] })}
                        style={{ border:0,background:'none',fontSize:14,color:'#FF69B4',cursor:'pointer' }}>+</button>
                    </div>
                    {(el.choiceOptions||[]).map((ch, idx) => (
                      <div key={ch.id} style={{ padding:6,marginBottom:4,border:'1px solid #eee',borderRadius:6,background:'#fafafa' }}>
                        <input value={ch.text} onChange={e => { const cs=[...(el.choiceOptions||[])]; cs[idx]={...ch,text:e.target.value}; updateElement({...el,choiceOptions:cs}); }}
                          placeholder="选项文本" style={{ width:'100%',padding:3,fontSize:10,border:'1px solid #e0e0e0',borderRadius:4 }} />
                        <select
                          value={ch.target ? `${ch.target.kind}:${ch.target.kind==='block'?ch.target.blockId:ch.target.roomId}` : ''}
                          onChange={e => {
                            const cs=[...(el.choiceOptions||[])]; const v=e.target.value;
                            if (!v) { cs[idx]={...ch,target:undefined}; }
                            else if (v.startsWith('block:')) { cs[idx]={...ch,target:{kind:'block',blockId:v.slice(6)}}; }
                            else if (v.startsWith('room:')) { cs[idx]={...ch,target:{kind:'room',roomId:v.slice(5)}}; }
                            updateElement({...el,choiceOptions:cs});
                          }}
                          style={{ width:'100%',padding:2,fontSize:9,border:'1px solid #e0e0e0',borderRadius:4,marginTop:2 }}>
                          <option value="">(未连接)</option>
                          {choiceBlockTargets.length>0 && <optgroup label="Block">
                            {choiceBlockTargets.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
                          </optgroup>}
                          {choiceRoomTargets.length>0 && <optgroup label="Room">
                            {choiceRoomTargets.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                          </optgroup>}
                        </select>
                        <button onClick={() => updateElement({...el, choiceOptions: (el.choiceOptions||[]).filter((_,i)=>i!==idx) })}
                          style={{ border:0,background:'none',fontSize:9,color:'#E53935',cursor:'pointer',marginTop:2 }}>× 删除</button>
                      </div>
                    ))}
                  </div>
                )}

                {el.type === 'reward' && (
                  <div>
                    <div className="fg"><label>奖励类型</label>
                      <select value={el.rewardType} onChange={e => updateElement({...el, rewardType: e.target.value as RewardSubType})}>
                        {REWARD_TYPES.map(rt => <option key={rt.type} value={rt.type}>{rt.icon} {rt.label}</option>)}
                      </select>
                    </div>
                    <div className="fg"><label>名称</label><input value={el.rewardName} onChange={e => updateElement({...el, rewardName: e.target.value})} placeholder="如：蓝色夏威夷配方" /></div>
                    <div className="fg"><label>图标/Emoji</label><input value={el.rewardIcon} onChange={e => updateElement({...el, rewardIcon: e.target.value})} placeholder="如：🍹" /></div>
                    <div className="fg"><label>描述</label><textarea value={el.rewardDesc} onChange={e => updateElement({...el, rewardDesc: e.target.value})} placeholder="获得物品的简短描述…" style={{ minHeight: 40 }} /></div>
                    <div className="fg"><label>关联素材</label>
                      <select value={el.rewardAssetId} onChange={e => updateElement({...el, rewardAssetId: e.target.value})}>
                        <option value="">不关联</option>
                        {assets.filter(a=>a.type==='souvenir'||a.type==='sticker').map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
                      </select>
                    </div>
                  </div>
                )}

                {/* end_event */}
                {el.type === 'end_event' && (
                  <>
                    <div className="fg"><label>🚪 事件结束后的去向</label>
                      <select value={el.routeAction} onChange={e => updateElement({...el, routeAction: e.target.value as 'next_event' | 'return_map' | 'ending'})}>
                        <option value="next_event">▶ 流转到指定事件（紧接着继续）</option>
                        <option value="ending">🏁 进入结局</option>
                        <option value="return_map">🗺️ 回到地图（自由探索）</option>
                      </select>
                    </div>
                    {el.routeAction === 'next_event' && (
                      <div className="fg"><label>目标事件</label>
                        <select value={el.targetEventId} onChange={e => updateElement({...el, targetEventId: e.target.value})}>
                          <option value="">(选择要流转到的事件)</option>
                          {events.filter(ev => ev.id !== selectedScene?.eventId).map(ev => (
                            <option key={ev.id} value={ev.id}>{ev.name}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div style={{fontSize:10,color:'#888',marginTop:4}}>
                      {el.routeAction === 'next_event'
                        ? '事件结束后直接进入指定事件，不中断。'
                        : el.routeAction === 'ending'
                          ? '事件结束后进入结局阶段。'
                          : '事件结束后回到自由移动界面。后续事件（nextEventIds）会在日程中解锁。'}
                    </div>
                  </>
                )}

                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid #eee' }}>
                  <button onClick={() => { delElement(el.id); setEditingElemId(null); }}
                    style={{ width:'100%',padding:'6px',border:'1px solid #E53935',borderRadius:6,background:'#fff',color:'#E53935',cursor:'pointer',fontSize:11,fontWeight:600 }}>🗑 删除</button>
                </div>
              </div>
            );
};
