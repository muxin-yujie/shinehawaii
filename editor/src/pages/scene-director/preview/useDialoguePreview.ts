// scene-director/preview/useDialoguePreview.ts
//
// 从 SceneDirector.tsx 原样切出:postToServer (760–771) + useDialoguePreview (774–836)。
// 这是对话运行时(createDialogueRuntime)+ Room 流程运行时(createSceneFlowRuntime)的薄适配器。
//
// ⚠️ import 路径:@core/* 是别名不用动;data/* 和 shared/* 是相对路径,按你的目录层级调整
//    (下面假设本文件在 <原 SceneDirector 目录>/scene-director/preview/ 下)。shared 那条 5 层
//    深的最好用别名替掉。
import React from 'react';
import type { Character, ScenePrompt } from '../../../data/types';
import { generateNpcReply } from '../../../data/ai-generate';
import { createDialogueRuntime } from '@shared/dialogueRuntime.js';
import type { StructuredDebugEvent } from '@shared/dialogueRuntime.js';
import { createSceneFlowRuntime, applyDialogueVariablePatch } from '../../../../../shared/sceneFlowRuntime.js';

// 原 760–771
const postToServer = async (params: Parameters<typeof generateNpcReply>[0]) => {
  console.log('🌺 POST /api/chat', params.charName, '"' + params.playerMessage.slice(0, 40) + '"');
  const r = await fetch('http://localhost:3000/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await r.json();
  if (data.error) { console.error('❌ Server:', data.error); throw new Error(data.error); }
  console.log('✅ NPC:', data.en?.slice(0, 60));
  return data;
};

// 原 774–836:薄 hook — 对话运行时适配器
export type StructuredDebugRecord = StructuredDebugEvent & {
  id: string;
  createdAt: number;
};

export function useDialoguePreview(
  sceneContext: string,
  characters: Character[],
  selectedScene: ScenePrompt | null,
  onRoomCompleted?: (result: any) => void,
) {
  const [, force] = React.useReducer((x: number) => x + 1, 0);
  const rtRef = React.useRef<ReturnType<typeof createDialogueRuntime> | null>(null);
  const flowRef = React.useRef<ReturnType<typeof createSceneFlowRuntime> | null>(null);
  const [flowSnap, setFlowSnap] = React.useState<any>(null);
  const lastEventIdRef = React.useRef<string | null>(null);
  const debugSeqRef = React.useRef(0);
  const [structuredDebugLog, setStructuredDebugLog] = React.useState<StructuredDebugRecord[]>([]);
  if (!rtRef.current) {
    rtRef.current = createDialogueRuntime({
      transport: postToServer,
      sceneContext, characters,
      onChange: () => force(),
    });
    rtRef.current.setOnStructuredDebug((event: StructuredDebugEvent) => {
      const createdAt = Date.now();
      debugSeqRef.current += 1;
      setStructuredDebugLog(prev => {
        const next = [...prev, {
          ...event,
          id: `structured-${createdAt}-${debugSeqRef.current}`,
          createdAt,
        }];
        return next.slice(-24);
      });
    });
  }
  const r = rtRef.current;
  r.setContext(sceneContext, characters);

  React.useEffect(() => {
    debugSeqRef.current = 0;
    setStructuredDebugLog([]);
  }, [selectedScene?.eventId]);

  // 只在切换事件时初始化 event state，不在每次 render 重置
  const eventId = selectedScene?.eventId || null;
  if (eventId !== lastEventIdRef.current) {
    lastEventIdRef.current = eventId;
    const rules = selectedScene?.actionRules || [];
    const variables = Object.fromEntries(
      (selectedScene?.eventVariables || []).map(v => [v.key, v.initialValue])
    );
    r.setEventState(rules, { variables, roomVariables: flowRef.current?.getState?.().roomVariables || {}, triggeredActionIds: [] });
  } else {
    const rules = selectedScene?.actionRules || [];
    r.setEventState(rules, { ...r.getEventState(), roomVariables: flowRef.current?.getState?.().roomVariables || {} });
  }

  // ── Room 预览 Runtime ──
  if (!flowRef.current) {
    flowRef.current = createSceneFlowRuntime({
      blocks: selectedScene?.sceneBlocks || [],
      rooms: selectedScene?.rooms || [],
      positions: selectedScene?.positions || [],
      variants: selectedScene?.variants || [],
      connections: (selectedScene?.connections || []) as any[],
      mainFlowNodes: selectedScene?.mainFlowNodes || [],
      onRoomCompleted: onRoomCompleted || ((_result: any) => {}),
      onStateChanged: () => {
        if (flowRef.current) setFlowSnap(flowRef.current.getState());
        const current = r.getEventState();
        r.setEventState(selectedScene?.actionRules || [], {
          ...current,
          roomVariables: flowRef.current?.getState?.().roomVariables || current.roomVariables || {},
        });
      },
    });
    (r as any).setOnActionApplied((result: any) => {
      applyDialogueVariablePatch({
        roomVariablePatch: result?.roomVariablePatch,
        eventVariablePatch: result?.eventVariablePatch,
        flowRuntime: flowRef.current,
        onUpdateEventVariables: (patch: any) => {
          const current = r.getEventState();
          r.setEventState(selectedScene?.actionRules || [], {
            ...current,
            variables: { ...(current.variables || {}), ...(patch || {}) },
            roomVariables: flowRef.current?.getState?.().roomVariables || current.roomVariables || {},
          });
        },
      });
      const current = r.getEventState();
      r.setEventState(selectedScene?.actionRules || [], {
        ...current,
        roomVariables: flowRef.current?.getState?.().roomVariables || current.roomVariables || {},
      });
      if (flowRef.current) setFlowSnap(flowRef.current.getState());
    });
  }

  const s = r.getState();
  return {
    queue: s.queue, idx: s.idx, line: s.line, loading: s.loading,
    input: r.getInput(), setInput: r.setInput,
    show: r.show, advance: r.advance, reset: r.reset,
    send: r.send, genFirstLine: r.genFirstLine,
    eventState: r.getEventState(),
    structuredDebugLog,
    flowSnap, flowRef,
  };
}

export type DialoguePreview = ReturnType<typeof useDialoguePreview>;
