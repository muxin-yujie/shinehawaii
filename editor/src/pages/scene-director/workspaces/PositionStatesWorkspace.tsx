// scene-director/workspaces/PositionStatesWorkspace.tsx
// 从 SceneDirector.tsx 中栏路由的 positionStates 分支 (原 2478 IIFE,body 2479–2540) 抽出。
// body 字节照搬;workspaceView 改为 narrowed prop,其余从 useSceneDirector() 取。
// setWorkspaceView / setSelectedVariantId 用 shim 保留旧名,body 不改。
import React from 'react';
import { useSceneDirector, type WorkspaceView } from '../context/SceneDirectorContext';
import { idGen } from '../../utils';

export const PositionStatesWorkspace: React.FC<{
  workspaceView: Extract<WorkspaceView, { kind: 'positionStates' }>;
}> = ({ workspaceView }) => {
  const { selectedScene, selectedVariantId, updateScene, select, goto } = useSceneDirector();
  const setWorkspaceView = goto;
  const setSelectedVariantId = (v: string | null) => select({ variant: v });

            const pos = (selectedScene?.positions||[]).find((p:any)=>p.id===workspaceView.positionId);
            const posVariants = (selectedScene?.variants||[]).filter((v:any)=>v.positionId===workspaceView.positionId).sort((a:any,b:any)=>(a.isDefault?1:0)-(b.isDefault?1:0));
            const room = (selectedScene?.rooms||[]).find((r:any)=>r.id===workspaceView.roomId);
            return (<>
              <div style={{padding:'6px 10px',background:'#F8F6FF',borderBottom:'1px solid #DDD6FE',display:'flex',alignItems:'center',gap:8,fontSize:10}}>
                <button onClick={()=>setWorkspaceView({kind:'roomMap',roomId:workspaceView.roomId})}
                  style={{border:'none',background:'none',cursor:'pointer',color:'#7C3AED',fontSize:12}}>←</button>
                <span style={{color:'#999'}}>{room?.name||''} › {pos?.name||''} ›</span>
                <span style={{fontWeight:600,color:'#7C3AED'}}>状态</span>
              </div>
              <div style={{flex:1,overflowY:'auto',padding:10}}>
                {posVariants.length===0 && (
                  <div style={{textAlign:'center',padding:30,color:'#999',fontSize:11}}>此位置还没有状态<br/>
                    <button onClick={()=>{
                      const varId=idGen('var');
                      const vs=[...(selectedScene?.variants||[]),{id:varId,positionId:pos!.id,name:'默认',isDefault:true,entryBlockId:''}];
                      updateScene({...selectedScene!,variants:vs});
                    }} style={{marginTop:8,padding:'6px 14px',borderRadius:6,border:'1px solid #86EFAC',background:'#F0FDF4',color:'#16A34A',cursor:'pointer',fontSize:10}}>+ 创建默认状态</button>
                  </div>
                )}
                {posVariants.map((v:any,i:number)=>{
                  const isDefault=v.isDefault;
                  const allBlocks=(selectedScene?.sceneBlocks||[]).filter((b:any)=>b.positionVariantId===v.id);
                  const hasEntry=!!v.entryBlockId&&allBlocks.some((b:any)=>b.id===v.entryBlockId);
                  let chainCount=0,cur2=v.entryBlockId,seen2=new Set<string>();
                  while(cur2&&allBlocks.find((b:any)=>b.id===cur2)&&!seen2.has(cur2)&&chainCount<100){chainCount++;seen2.add(cur2);const cb=allBlocks.find((b:any)=>b.id===cur2);cur2=cb?.completionAction?.type==='next_block'?(cb.completionAction as any).targetBlockId:undefined;}
                  const orphanCount=allBlocks.length-chainCount;
                  const conds=v.conditions||[];
                  return (
                    <div key={v.id}
                      onClick={()=>{
                        setSelectedVariantId(v.id);
                        setWorkspaceView({kind:'variantContent',roomId:workspaceView.roomId,positionId:workspaceView.positionId,variantId:v.id});
                      }}
                      style={{padding:10,marginBottom:6,borderRadius:10,cursor:'pointer',
                        background:isDefault?'#FFFDF5':'#fff',border:isDefault?'2px solid #FCD34D':'1px solid #e8e8e8',
                        boxShadow:selectedVariantId===v.id?'0 0 0 2px rgba(124,58,237,.3)':'0 1px 3px rgba(0,0,0,.05)'}}>
                      <div style={{display:'flex',alignItems:'center',gap:8}}>
                        <span style={{fontSize:14,fontWeight:700,color:isDefault?'#92400E':'#333'}}>{v.name}</span>
                        <span style={{fontSize:8,color:'#999'}}>#{i+1}</span>
                        {isDefault&&<span style={{fontSize:8,background:'#FEF3C7',color:'#92400E',padding:'1px 6px',borderRadius:99}}>默认</span>}
                        {hasEntry?null:<span style={{fontSize:8,background:'#FED7D7',color:'#C53030',padding:'1px 6px',borderRadius:99}}>⚠ 无起始内容</span>}
                        <div style={{flex:1}} />
                        {!isDefault && (
                          <button onClick={(e) => {
                            e.stopPropagation();
                            if (!confirm(`删除状态「${v.name}」？\n关联的 ${allBlocks.length} 个内容块不会删除，但会变成游离块。`)) return;
                            const vs = (selectedScene?.variants||[]).filter((x:any) => x.id !== v.id);
                            updateScene({...selectedScene!, variants: vs});
                          }}
                          style={{border:'none',background:'none',cursor:'pointer',fontSize:12,color:'#E53E3E',padding:'0 4px',flexShrink:0}}
                          title="删除此状态">✕</button>
                        )}
                      </div>
                      {!isDefault&&conds.length>0&&(
                        <div style={{marginTop:4,fontSize:9,color:'#666'}}>
                          当 {conds.map((c:any,ci:number)=><span key={ci}>{ci>0?' 且 ':''}<b>{c.key}</b> {c.operator==='equals'?'是':c.operator} <b>{String(c.value)}</b></span>)}
                        </div>
                      )}
                      {isDefault&&<div style={{marginTop:4,fontSize:9,color:'#999'}}>其他条件不满足时使用</div>}
                      <div style={{marginTop:4,fontSize:8,color:'#999'}}>
                        {chainCount} 个内容步骤{hasEntry?' · 有起始内容':''}{orphanCount>0?` · ${orphanCount} 未连接`:''}
                      </div>
                    </div>
                  );
                })}
                <button onClick={()=>{
                  const varId=idGen('var');
                  const vs=[...(selectedScene?.variants||[]),{id:varId,positionId:pos!.id,name:'新状态',isDefault:false,entryBlockId:''}];
                  updateScene({...selectedScene!,variants:vs});
                }} style={{width:'100%',padding:'6px',borderRadius:6,border:'1px dashed #DDD6FE',background:'#fff',color:'#7C3AED',fontSize:9,cursor:'pointer',fontWeight:600}}>+ 添加状态</button>
              </div>
            </>);
};