// scene-director/components/EventPromptEditor.tsx (176–207)
import React from 'react';
import type { ScenePrompt } from '../../../data/types';

export const EventPromptEditor: React.FC<{ scene: ScenePrompt | null; onChange: (s: ScenePrompt) => void }> = ({ scene, onChange }) => {
  const [open, setOpen] = React.useState(false);
  if (!scene) return null;
  return (
    <div style={{ background:'#fff',borderBottom:'1px solid #eee' }}>
      <div onClick={() => setOpen(!open)} style={{ padding:'8px 12px',display:'flex',alignItems:'center',gap:6,cursor:'pointer',fontSize:10,fontWeight:600,color:'#666' }}>
        <span>{open ? '▼' : '▶'}</span> 📋 事件总Prompt
        {(scene.aiContext || scene.aiPrompt) && <span style={{ fontSize:8,background:'#EDE9FE',color:'#7C3AED',padding:'0 4px',borderRadius:99 }}>已设</span>}
      </div>
      {open && (
        <div style={{ padding:'0 12px 10px' }}>
          <div style={{ marginBottom:6 }}>
            <label style={{ fontSize:9,color:'#999',display:'block',marginBottom:2 }}>事件详情（aiPrompt）— 时间、地点、人物、正在发生什么</label>
            <textarea value={scene.aiPrompt||''} onChange={e => onChange({...scene, aiPrompt: e.target.value})}
              placeholder={`例如：
时间：Day2 黄昏 18:00
地点：Waikiki海滩酒吧
人物：调酒师Kaimana正在吧台擦杯子
事件：今晚酒吧有日落鸡尾酒活动，Kaimana正在准备特调。玩家刚浮潜完路过，手臂擦伤。如果对话愉快，Kaimana会透露秘密海滩的位置。`}
              style={{ width:'100%',minHeight:80,padding:6,fontSize:10,border:'1px solid #e0e0e0',borderRadius:6,resize:'vertical',fontFamily:'inherit' }} />
          </div>
          <div>
            <label style={{ fontSize:9,color:'#999',display:'block',marginBottom:2 }}>前情提要（aiContext）— 这件事发生前玩家经历了什么，补充背景</label>
            <textarea value={scene.aiContext||''} onChange={e => onChange({...scene, aiContext: e.target.value})}
              placeholder="如：Day1 玩家抵达夏威夷，在机场遇到花环阿姨，第一次听说这家酒吧…"
              style={{ width:'100%',minHeight:44,padding:6,fontSize:10,border:'1px solid #e0e0e0',borderRadius:6,resize:'vertical',fontFamily:'inherit' }} />
          </div>
        </div>
      )}
    </div>
  );
};
