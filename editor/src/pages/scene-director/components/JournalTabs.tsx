// scene-director/components/JournalTabs.tsx (839–914)
import React from 'react';
import type { StructuredDebugRecord } from '../preview/useDialoguePreview';

const formatPairs = (obj: Record<string, any> | undefined, emptyText: string) => {
  const pairs = Object.entries(obj || {}).filter(([, value]) => value !== undefined && value !== null && value !== '');
  if (!pairs.length) return emptyText;
  return pairs.map(([key, value]) => `${key}=${String(value)}`).join(' · ');
};

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString([], {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const reasonLabelMap: Record<StructuredDebugRecord['actionReason'], string> = {
  passed: '动作通过',
  no_rules: '还没接到规则',
  no_action: '未提议动作',
  not_allowed: '动作不在白名单',
  rule_missing: '没找到对应规则',
  already_triggered: '动作已触发过',
  speaker_not_allowed: '说话人不匹配',
  condition_failed: '条件未满足',
};

export const JournalTabs: React.FC<{
  characters: import('../../../data/types').Character[];
  events: { id: string; name: string; description?: string; day?: string; timeSlot?: string; type?: string }[];
  structuredDebugLog?: StructuredDebugRecord[];
}> = ({ characters, events, structuredDebugLog = [] }) => {
  const editorChars = characters || [];
  const souvenirs: any[] = [];  // rewards 数据需扩展 props 才可用
  const stamps: any[] = [];     // 同上
  const [tab, setTab] = React.useState('characters');
  const TABS = [
    {id:'characters',icon:'💕',label:'邂逅人物'},
    {id:'souvenirs',icon:'🎀',label:'纪念品'},
    {id:'stamps',icon:'⭐',label:'旅游印记'},
    {id:'journal',icon:'📝',label:'日志'},
  ];
  return (<>
    <div className="v18-ov-tabs">{TABS.map(t => (
      <button key={t.id} className={`v18-ov-tab${tab===t.id?' active':''}`} onClick={()=>setTab(t.id)}>
        <span className="v18-ov-tab-icon">{t.icon}</span><span>{t.label}</span>
      </button>
    ))}</div>
    <div className="v18-ov-body">
      {tab==='characters' && (
        editorChars.length===0 ? <div style={{textAlign:'center',padding:40,color:'var(--text-faint)'}}>暂无人物数据</div> :
        <div className="v18-char-grid">{editorChars.map(c => (
          <div key={c.id} className="v18-char-card">
            <div className="v18-char-avatar" style={{background:'#FFD1DC'}}>{c.emoji||'👤'}</div>
            <div style={{flex:1,minWidth:0}}>
              <div className="v18-char-name">{c.name}<span className="v18-char-badge">{c.role||'人物'}</span></div>
              <div className="v18-char-loc">📍 {c.nationality||c.firstMeetPointId||'未知'}</div>
              <div className="v18-char-note">{c.background||'暂无介绍'}</div>
            </div>
          </div>
        ))}</div>
      )}
      {tab==='souvenirs' && (
        souvenirs.length===0 ? <div style={{textAlign:'center',padding:40,color:'var(--text-faint)'}}>暂无纪念品</div> :
        <div className="v18-souv-grid">{souvenirs.map(s => (
          <div key={s.id} className="v18-souv-card">
            <span className="v18-souv-icon">{s.icon||'🎀'}</span>
            <div className="v18-souv-name">{s.name}</div>
            <span className="v18-souv-from">{s.sourceEventId||'???'}</span>
            <div className="v18-souv-desc">{s.description||''}</div>
          </div>
        ))}</div>
      )}
      {tab==='stamps' && (
        stamps.length===0 ? <div style={{textAlign:'center',padding:40,color:'var(--text-faint)'}}>暂无旅游印记</div> :
        <div className="v18-stamps-row">{stamps.map(s => (
          <div key={s.id} className="v18-stamp">
            <div className="v18-stamp-circle">
              <span className="v18-stamp-icon">{s.icon||'⭐'}</span>
              <div className="v18-stamp-code">{s.name}</div>
              <div className="v18-stamp-date">{s.sourceEventId||''}</div>
            </div>
            <div className="v18-stamp-label">{s.description||''}</div>
          </div>
        ))}</div>
      )}
      {tab==='journal' && (
        <div style={{display:'grid',gap:18}}>
          <section>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
              <div style={{fontSize:12,fontWeight:700,color:'var(--text)'}}>事件日志</div>
              <div style={{fontSize:10,color:'var(--text-faint)'}}>旅行层</div>
            </div>
            {(!events || events.length===0) ? (
              <div style={{textAlign:'center',padding:'20px 0',color:'var(--text-faint)'}}>暂无事件日志</div>
            ) : (
              <div className="v18-journal-list">{events.slice(0,20).map((ev, i) => (
                <article key={ev.id || i} className="v18-journal-entry">
                  <div className="v18-journal-date">
                    <span className="v18-journal-day">{ev.day||'??'}</span>
                    <span className="v18-journal-time">{ev.timeSlot||''}</span>
                  </div>
                  <div className="v18-journal-body">
                    <h4>{ev.name}</h4>
                    <p>{ev.description||'暂无描述'}</p>
                  </div>
                </article>
              ))}</div>
            )}
          </section>

          <section style={{borderTop:'1px solid var(--line)',paddingTop:14}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
              <div style={{fontSize:12,fontWeight:700,color:'var(--text)'}}>开发者日记</div>
              <div style={{fontSize:10,color:'var(--text-faint)'}}>AI 结构化对话</div>
            </div>
            {structuredDebugLog.length === 0 ? (
              <div style={{textAlign:'center',padding:'20px 0',color:'var(--text-faint)'}}>还没有结构化对话记录</div>
            ) : (
              <div style={{display:'grid',gap:10}}>
                {[...structuredDebugLog].slice(-8).reverse().map((entry) => {
                  const hasEventPatch = Object.keys(entry.eventVariablePatch || {}).length > 0;
                  const hasRoomPatch = Object.keys(entry.roomVariablePatch || {}).length > 0;
                  const filteredChanged = formatPairs(entry.rawSlots, '') !== formatPairs(entry.filteredSlots, '');
                  return (
                    <article
                      key={entry.id}
                      style={{
                        border:'1px solid var(--line)',
                        borderRadius:10,
                        background:'rgba(255,252,247,0.9)',
                        padding:12,
                        display:'grid',
                        gap:8,
                      }}
                    >
                      <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center'}}>
                        <div style={{minWidth:0}}>
                          <div style={{fontSize:12,fontWeight:700,color:'var(--text)'}}>
                            {entry.phase === 'send' ? '玩家回合' : '开场白'}
                            {entry.speakerName ? ` · ${entry.speakerName}` : ''}
                          </div>
                          <div style={{fontSize:10,color:'var(--text-faint)'}}>{formatTime(entry.createdAt)}</div>
                        </div>
                        <div
                          style={{
                            flexShrink:0,
                            padding:'4px 8px',
                            borderRadius:999,
                            fontSize:10,
                            fontWeight:700,
                            color: entry.actionAccepted ? '#0F766E' : 'var(--text-muted)',
                            background: entry.actionAccepted ? 'rgba(15,118,110,0.12)' : 'rgba(138,95,106,0.08)',
                          }}
                        >
                          {reasonLabelMap[entry.actionReason]}
                        </div>
                      </div>

                      {entry.playerMessage ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          玩家说了：{entry.playerMessage}
                        </div>
                      ) : null}

                      <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                        提取槽位：{formatPairs(entry.rawSlots, '未提取')}
                      </div>

                      {filteredChanged ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          生效槽位：{formatPairs(entry.filteredSlots, '没有命中可用槽位')}
                        </div>
                      ) : null}

                      <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                        提议动作：{entry.proposedAction || '未提议'}
                      </div>

                      {entry.failedCondition ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          卡住条件：{[entry.failedCondition.key, entry.failedCondition.operator, entry.failedCondition.value].filter(Boolean).join(' ')}
                        </div>
                      ) : null}

                      {hasEventPatch ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          事件变量变化：{formatPairs(entry.eventVariablePatch, '无')}
                        </div>
                      ) : null}

                      {hasRoomPatch ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          房间变量变化：{formatPairs(entry.roomVariablePatch, '无')}
                        </div>
                      ) : null}

                      {(entry.clueLineZh || entry.clueLineEn || entry.successLineZh || entry.successLineEn) ? (
                        <div style={{fontSize:11.5,color:'var(--text-mid)',lineHeight:1.6}}>
                          线索反馈：{entry.clueLineZh || entry.clueLineEn || entry.successLineZh || entry.successLineEn}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  </>);
};
