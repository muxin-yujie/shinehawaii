// scene-director/workspaces/VariantContentWorkspace.tsx
// 从 SceneDirector.tsx 中栏路由的 variantContent 分支抽出。body 字节照搬。
import React from 'react';
import { useSceneDirector, useSceneActions, type WorkspaceView } from '../context/SceneDirectorContext';
import { idGen } from '../../utils';
import { emptySceneBlock } from '../model/factories';
import { toContentFlowNodes } from '../model/flowAdapters';
import { FlowEditor } from '../../../components/LinearFlowEditor';

export const VariantContentWorkspace: React.FC<{
  workspaceView: Extract<WorkspaceView, { kind: 'variantContent' }>;
}> = ({ workspaceView }) => {
  const { selectedScene, activeSceneId, updateScene, select, goto } = useSceneDirector();
  const { updateBlock, deleteBlock } = useSceneActions();
  const setActiveSceneId = (v: string | null) => select({ block: v });
  const setEditingElemId = (v: string | null) => select({ elem: v });
  const setWorkspaceView = goto;
  const updateSceneBlock = (b: any) => updateBlock(b);
  const delSceneBlock = (id: string) => {
    const r = deleteBlock(id);
    if (!r.ok && r.blockedByEntryVariant)
      alert(`这是 "${r.blockedByEntryVariant}" 的入口 Block,不能直接删除。\n请在 Variant 面板中「替换入口画面」或「删除整个 Variant」。`);
  };

            const v = (selectedScene?.variants||[]).find((x:any)=>x.id===workspaceView.variantId);
            const p = v ? (selectedScene?.positions||[]).find((x:any)=>x.id===v.positionId) : null;
            const r = p ? (selectedScene?.rooms||[]).find((x:any)=>x.id===p.roomId) : null;
            const vBlocks = (selectedScene?.sceneBlocks||[]).filter((b:any)=>b.positionVariantId===workspaceView.variantId);
            const entryBlock = v ? vBlocks.find((b:any)=>b.id===v.entryBlockId) : null;
            // 从入口 Block 出发，沿 next_block 构建有序步骤链
            const steps: any[] = [];
            const badSteps: any[] = [];
            const visited = new Set<string>();
            const queue = entryBlock ? [entryBlock] : [];
            let iterGuard = 0;
            while (queue.length > 0 && iterGuard < 100) {
              const cur = queue.shift()!;
              if (visited.has(cur.id)) continue;
              steps.push(cur); visited.add(cur.id); iterGuard++;
              // 沿 completionAction 继续
              const ca = cur.completionAction as any;
              if (ca?.targetBlockId && (ca.type === 'next_block' || ca.type === 'choice_branch' || ca.type === 'random_branch')) {
                const tid = ca.targetBlockId;
                if (tid === cur.id) { badSteps.push({block:cur,reason:'自引用'}); continue; }
                const next = vBlocks.find((b:any)=>b.id===tid);
                if (!next) { badSteps.push({block:cur,reason:`目标不存在: ${tid}`}); continue; }
                if (ca.type === 'next_block' && next.positionVariantId !== workspaceView.variantId) { badSteps.push({block:cur,reason:'跨 Variant 跳转'}); continue; }
                queue.push(next);
              }
              // 也沿 choiceOptions 和 branches 的目标继续（不标 orphan）
              for (const el of (cur.elements||[])) {
                if (el.type==='choice') for (const opt of (el.choiceOptions||[])) {
                  if ((opt as any).next_scene_id) { const t = vBlocks.find((b:any)=>b.id===(opt as any).next_scene_id||b.scene_id===(opt as any).next_scene_id); if(t) queue.push(t); }
                }
              }
              if ((cur.branches||[]).length>0) for (const br of cur.branches) {
                if ((br as any).next_scene_id) { const t = vBlocks.find((b:any)=>b.id===(br as any).next_scene_id||b.scene_id===(br as any).next_scene_id); if(t) queue.push(t); }
              }
            }
            if (iterGuard >= 100) badSteps.push({block:steps[steps.length-1],reason:'链过长或死循环'});
            // 不在链中的其他 Block
            const orphanBlocks = vBlocks.filter((b:any)=>!visited.has(b.id));
            const lastStep = steps[steps.length-1];
            const stepIcon = (b:any) => {
              const types = (b.elements||[]).map((e:any)=>e.type);
              if (types.includes('dialogue')) return '💬';
              if (types.includes('choice')) return '🔀';
              if (types.includes('reward')) return '🎁';
              if (types.includes('narration')) return '📖';
              return '🎬';
            };
            return (<>
              <div style={{padding:'6px 10px',background:'#F8F6FF',borderBottom:'1px solid #DDD6FE',display:'flex',alignItems:'center',gap:8,fontSize:10}}>
                <button onClick={()=>setWorkspaceView({kind:'positionStates',roomId:workspaceView.roomId,positionId:workspaceView.positionId})}
                  style={{border:'none',background:'none',cursor:'pointer',color:'#7C3AED',fontSize:12}}>←</button>
                <span style={{color:'#999'}}>{r?.name} › {p?.name} › {v?.name} ›</span>
                <span style={{fontWeight:600,color:'#7C3AED'}}>内容流程</span>
                <div style={{flex:1}} />
                <button onClick={()=>{
                  const bid=idGen('scn');const nb=emptySceneBlock(0);nb.id=bid;nb.positionVariantId=v!.id;
                  const blockIdx = vBlocks.length + 1;
                  nb.scene_name=`${p?.name||''} · ${v?.name||''} · 内容${blockIdx}`;
                  if (!v!.entryBlockId) {
                    // 还没有入口 → 设此 block 为入口
                    const vs=(selectedScene?.variants||[]).map((x:any)=>x.id===v!.id?{...x,entryBlockId:bid}:x);
                    updateScene({...selectedScene!,variants:vs,sceneBlocks:[...(selectedScene?.sceneBlocks||[]),nb]});
                  } else {
                    // 有入口 → 接在最后，一次 updateScene 搞定（避免两次更新互相覆盖）
                    const ls=steps[steps.length-1];
                    let sbs = [...(selectedScene?.sceneBlocks||[])];
                    if(ls){
                      const oa=ls.completionAction;
                      if(oa&&oa.type!=='next_block'){nb.completionAction=oa as any;}
                      sbs = sbs.map(b => b.id===ls.id ? {...ls, completionAction:{type:'next_block',targetBlockId:bid} as any} : b);
                    }
                    sbs.push(nb);
                    updateScene({...selectedScene!, sceneBlocks: sbs});
                  }
                  setActiveSceneId(bid);setEditingElemId(null);
                }} style={{border:'1px solid #86EFAC',background:'#F0FDF4',color:'#166534',fontSize:9,fontWeight:600,cursor:'pointer',borderRadius:4,padding:'1px 8px',flexShrink:0}}>＋ 加内容</button>
              </div>
              <div style={{overflowX:'auto',padding:10}}>
                {steps.length===0 && !entryBlock && (
                  <div style={{textAlign:'center',padding:20}}>
                    <p style={{fontSize:10,color:'#999'}}>此状态还没有内容</p>
                    <button onClick={()=>{
                      const bid=idGen('scn');const eb=emptySceneBlock(0);eb.id=bid;eb.positionVariantId=v!.id;
                      eb.scene_name=`${p?.name||''} · ${v?.name||''} · 起始内容`;
                      const vs=(selectedScene?.variants||[]).map((x:any)=>x.id===v!.id?{...x,entryBlockId:bid}:x);
                      updateScene({...selectedScene!,variants:vs,sceneBlocks:[...(selectedScene?.sceneBlocks||[]),eb]});
                    }} style={{padding:'6px 14px',borderRadius:6,border:'1px solid #86EFAC',background:'#F0FDF4',color:'#16A34A',cursor:'pointer',fontSize:10,marginTop:8}}>+ 创建起始内容</button>
                  </div>
                )}
                <FlowEditor
                  nodes={toContentFlowNodes(vBlocks, v?.entryBlockId, activeSceneId)}
                  activeId={activeSceneId}
                  onSelectNode={(id) => { setActiveSceneId(id); setEditingElemId(null); }}
                  onInsertOnEdge={(_edgeId) => {
                    const bid=idGen('scn');const nb=emptySceneBlock(0);nb.id=bid;nb.positionVariantId=v!.id;
                    nb.scene_name=`${p?.name||''} · ${v?.name||''} · 步骤${steps.length+1}`;
                    const ls=steps[steps.length-1];
                    if(ls){const oa=ls.completionAction;if(oa&&oa.type!=='next_block'){nb.completionAction=oa as any;}updateSceneBlock({...ls,completionAction:{type:'next_block',targetBlockId:bid} as any});}
                    updateScene({...selectedScene!,sceneBlocks:[...(selectedScene?.sceneBlocks||[]),nb]});
                    setActiveSceneId(bid);setEditingElemId(null);
                  }}
                  onDeleteNode={(id) => { delSceneBlock(id); }}
                  renderEmpty={() => (
                    <div style={{textAlign:'center',padding:30}}>
                      <p style={{fontSize:10,color:'#999'}}>此状态还没有内容</p>
                      <button onClick={()=>{
                        const bid=idGen('scn');const eb=emptySceneBlock(0);eb.id=bid;eb.positionVariantId=v!.id;
                        eb.scene_name=`${p?.name||''} · ${v?.name||''} · 起始内容`;
                        const vs=(selectedScene?.variants||[]).map((x:any)=>x.id===v!.id?{...x,entryBlockId:bid}:x);
                        updateScene({...selectedScene!,variants:vs,sceneBlocks:[...(selectedScene?.sceneBlocks||[]),eb]});
                      }} style={{padding:'6px 14px',borderRadius:6,border:'1px solid #86EFAC',background:'#F0FDF4',color:'#16A34A',cursor:'pointer',fontSize:10}}>+ 创建起始内容</button>
                    </div>
                  )}
                />
                {orphanBlocks.length>0 && (
                  <div style={{marginTop:12,paddingTop:8,borderTop:'1px solid #FED7AA'}}>
                    <div style={{fontSize:9,color:'#E8913A',marginBottom:4}}>⚠ 未连接的内容（{orphanBlocks.length}）</div>
                    {orphanBlocks.map((b:any)=>(
                      <div key={b.id} onClick={()=>{setActiveSceneId(b.id);setEditingElemId(null);}}
                        style={{padding:'4px 8px',marginBottom:2,borderRadius:4,fontSize:9,cursor:'pointer',background:'#FFFDF5',border:'1px solid #FED7AA'}}>
                        {b.scene_name||b.scene_id||'未命名'}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>);
};