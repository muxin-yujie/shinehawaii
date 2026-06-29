// scene-director/components/DictOverlayContent.tsx (917–973)
import React from 'react';

export const DictOverlayContent: React.FC<{ dict: { id?: string; word: string; translation?: string; explanation?: string; source?: string; tags?: string[]; phonetic?: string; audio?: string; type?: string }[]; collected: Set<string>; }> = ({ dict, collected }) => {
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<'all'|'culture'|'travel'>('all');
  const allTags = React.useMemo(() => {
    const seen = new Set<string>();
    const tags: string[] = [];
    dict.forEach(d => (d.tags||[]).forEach(t => { if(!seen.has(t)){seen.add(t);tags.push(t);} }));
    return tags;
  }, [dict]);
  const [tagFilter, setTagFilter] = React.useState('');
  const filtered = React.useMemo(() => dict.filter(d => {
    const ms = !search || d.word.toLowerCase().includes(search.toLowerCase()) || (d.translation||'').includes(search) || (d.explanation||'').includes(search);
    const mf = typeFilter==='all' || d.type===typeFilter;
    const mt = !tagFilter || (d.tags||[]).includes(tagFilter);
    return ms && mf && mt;
  }), [dict, search, typeFilter, tagFilter]);
  const hwCount = dict.filter(d => (d.tags||[]).some(t => t.includes('夏威夷'))).length;
  return (<>
    <div className="v18-ov-body">
      <div className="v18-dp-stats">
        <div className="v18-dp-stat"><div className="v18-dp-stat-num">{dict.length}</div><div className="v18-dp-stat-label">总收录</div></div>
        <div className="v18-dp-stat"><div className="v18-dp-stat-num">{hwCount}</div><div className="v18-dp-stat-label">夏威夷语</div></div>
        <div className="v18-dp-stat"><div className="v18-dp-stat-num">{collected.size}</div><div className="v18-dp-stat-label">已收集</div></div>
        <div className="v18-dp-stat"><div className="v18-dp-stat-num">{dict.length>0?Math.round(collected.size/dict.length*100)+'%':'0%'}</div><div className="v18-dp-stat-label">收集进度</div></div>
      </div>
      <div className="v18-dp-toolbar">
        <input className="v18-dp-search" placeholder="🔍 搜索单词…" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="v18-dp-filters">
          {['all','culture','travel'].map(t => (
            <button key={t} className={`v18-dp-filter${typeFilter===t?' active':''}`} onClick={()=>setTypeFilter(t as any)}>{t==='all'?'全部':t==='culture'?'文化':'旅行'}</button>
          ))}
        </div>
      </div>
      {allTags.length>0 && <div className="v18-dp-filters" style={{marginBottom:12}}>
        <button className={`v18-dp-filter${tagFilter===''?' active':''}`} onClick={()=>setTagFilter('')}>全部</button>
        {allTags.map(t => <button key={t} className={`v18-dp-filter${tagFilter===t?' active':''}`} onClick={()=>setTagFilter(t)}>{t}</button>)}
      </div>}
      {filtered.length===0 ? <div style={{textAlign:'center',padding:40,color:'var(--text-faint)'}}>📖 没有找到匹配的单词</div> :
        <div className="v18-dp-grid">{filtered.map(d => (
          <div key={d.id} className="v18-dp-card">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:2}}>
              <div className="v18-dp-card-word">{d.word}</div>
              {d.type && <span className="v18-dp-card-tag">{d.type==='culture'?'文化':'旅行'}</span>}
            </div>
            {d.phonetic && <div className="v18-dp-card-pron">{d.phonetic}</div>}
            {d.translation && <div className="v18-dp-card-def">{d.translation}</div>}
            {d.explanation && <div className="v18-dp-card-culture"><div className="v18-dp-card-culture-k">💡 Culture Note</div><div className="v18-dp-card-culture-t">{d.explanation}</div></div>}
            {d.source && <div className="v18-dp-card-from">📍 {d.source}</div>}
            <div className="v18-dp-card-btns">
              <button className="v18-dp-card-btn" onClick={()=>{if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(d.word);u.lang='en-US';u.rate=0.85;speechSynthesis.speak(u);}}}>🔊 发音</button>
              {collected.has(d.word) && <span style={{fontSize:9,color:'var(--gold)',display:'flex',alignItems:'center',gap:3}}>⭐ 已收集</span>}
            </div>
          </div>
        ))}</div>}
    </div>
  </>);
};
