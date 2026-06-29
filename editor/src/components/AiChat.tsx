import React, { useState, useRef, useEffect, useReducer, useCallback } from 'react';
import { marked } from 'marked';
import { getApiConfig, AiError } from '../data/ai-generate';
import { useDragResize } from './useDragResize';

marked.setOptions({ breaks: true, gfm: true });

interface Props {
  context?: string;
}

const SYSTEM_PROMPT = `你是 "language tour editor" 的 AI 设计助手，专精于游戏人设创作和场景设计。

你的能力：
- 为人设写详细的性格描述、说话风格、背景故事
- 为场景写氛围旁白（中英文双语）
- 为 NPC 对话写 AI Prompt（告诉 AI 如何扮演角色）
- 设计对话状态机（对话从打招呼到告别的自然流转）
- 为每个状态写具体的行为指令

你的风格：简洁、实用、有画面感。给出的内容可以直接粘贴到编辑器中。不需要过多解释性文字。

用户是独立游戏作者，在做夏威夷旅行互动叙事游戏。

当用户问"用什么图标"或"配什么emoji"时，推荐最合适的 1-2 个 emoji，并简单说明理由。`;

const MD_CSS = `
.ai-chat-md h1,.ai-chat-md h2,.ai-chat-md h3 { margin:8px 0 4px; font-size:1em; }
.ai-chat-md h1 { font-size:1.1em; }
.ai-chat-md p { margin:4px 0; }
.ai-chat-md ul,.ai-chat-md ol { margin:4px 0; padding-left:18px; }
.ai-chat-md li { margin:2px 0; }
.ai-chat-md code { background:#e8e8e8; padding:1px 5px; border-radius:3px; font-size:11px; }
.ai-chat-md pre { background:#2d2d2d; color:#e0e0e0; padding:8px 10px; border-radius:6px; overflow-x:auto; font-size:11px; margin:6px 0; }
.ai-chat-md pre code { background:none; padding:0; color:inherit; }
.ai-chat-md strong { font-weight:600; }
.ai-chat-md blockquote { border-left:3px solid #A855F7; margin:6px 0; padding:2px 10px; color:#666; }
.ai-chat-md hr { border:none; border-top:1px solid #e0e0e0; margin:8px 0; }
.ai-chat-md table { border-collapse:collapse; margin:6px 0; font-size:11px; }
.ai-chat-md th,.ai-chat-md td { border:1px solid #ddd; padding:3px 8px; text-align:left; }
.ai-chat-md th { background:#f5f5f5; }
`;

type Msg = { role: string; content: string };
type MsgAction =
  | { type: 'add'; role: string; content: string }
  | { type: 'updateLast'; content: string }
  | { type: 'clear' };

function msgReducer(state: Msg[], action: MsgAction): Msg[] {
  switch (action.type) {
    case 'add':
      return [...state, { role: action.role, content: action.content }];
    case 'updateLast': {
      if (state.length === 0) return state;
      const next = state.slice();
      next[next.length - 1] = { ...next[next.length - 1], content: action.content };
      return next;
    }
    case 'clear':
      return [];
    default:
      return state;
  }
}

function sanitizeHtml(html: string): string {
  return html.replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<(\w+)[^>]*\s(on\w+)=["'][^"']*["'][^>]*>/gi, '<$1>');
}

function flushPending(dispatch: React.Dispatch<MsgAction>, pending: React.MutableRefObject<string>, rafRef: React.MutableRefObject<number>) {
  if (rafRef.current) return;
  rafRef.current = requestAnimationFrame(() => {
    rafRef.current = 0;
    dispatch({ type: 'updateLast', content: pending.current });
  });
}

export const AiChat: React.FC<Props> = ({ context }) => {
  const [open, setOpen] = useState(false);
  const [msgs, dispatch] = useReducer(msgReducer, []);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number>(0);
  const pendingContent = useRef<string>('');

  const { pos, size, dragging, onDragStart, onResizeStart } = useDragResize(
    { x: 0, y: 0 }, { w: 420, h: 520 }
  );
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [msgs, open]);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    abortRef.current?.abort();
  }, []);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const cfg = getApiConfig();
    if (!cfg) { dispatch({ type: 'add', role: 'assistant', content: '请先在顶栏 ⚙️ API 设置中配置 API Key。' }); return; }

    const ctxLine = context ? `\n\n【当前编辑器上下文】${context}` : '';
    dispatch({ type: 'add', role: 'user', content: text });
    setInput('');
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT + ctxLine },
            ...msgs.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content: text },
          ],
          temperature: 0.7,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errText = await res.text();
        dispatch({ type: 'add', role: 'assistant', content: `请求失败 (${res.status}): ${errText.slice(0, 200)}` });
        setLoading(false);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        dispatch({ type: 'add', role: 'assistant', content: '无法读取响应流' });
        setLoading(false);
        return;
      }

      const decoder = new TextDecoder();
      let fullContent = '';

      // Set initial placeholder
      dispatch({ type: 'add', role: 'assistant', content: '' });
      setLoading(false);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const dataStr = line.slice(6).trim();
          if (dataStr === '[DONE]') break;

          try {
            const json = JSON.parse(dataStr);
            const delta = json.choices?.[0]?.delta?.content;
            if (delta) {
              fullContent += delta;
              pendingContent.current = fullContent; flushPending(dispatch, pendingContent, rafRef);
            }
          } catch { /* skip malformed JSON lines */ }
        }
      }

      // Ensure final content is set (fallback if stream produced nothing)
      if (!fullContent) {
        dispatch({ type: 'updateLast', content: '（无回复）' });
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        dispatch({ type: 'updateLast', content: '（已中止）' });
      } else if (err instanceof AiError) {
        dispatch({ type: 'add', role: 'assistant', content: `❌ ${err.message}` });
      } else {
        dispatch({ type: 'add', role: 'assistant', content: '请求失败，检查 API 设置和网络。' });
      }
    }
    setLoading(false);
    abortRef.current = null;
  };

  const cancel = () => {
    abortRef.current?.abort();
    setLoading(false);
  };

  return (
    <>
      <style>{MD_CSS}</style>
      <button onClick={() => setOpen(!open)} style={{
        position: 'fixed', bottom: 20, right: 20, zIndex: 500,
        width: 48, height: 48, borderRadius: '50%',
        border: 0, background: open ? '#666' : 'linear-gradient(135deg, #A855F7, #EC4899)',
        color: '#fff', fontSize: 20, cursor: 'pointer',
        boxShadow: '0 4px 16px rgba(168,85,247,.35)',
      }} title="AI 助手">
        🤖
      </button>

      {open && (
        <div ref={panelRef} style={{
          position: 'fixed', zIndex: 500,
          left: pos.x ? pos.x : undefined, top: pos.y ? pos.y : undefined,
          right: pos.x ? undefined : 80, bottom: pos.y ? undefined : 80,
          width: size.w, height: size.h, minWidth: 300, minHeight: 300, borderRadius: 14,
          background: '#fff', boxShadow: '0 8px 40px rgba(0,0,0,.2)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          <div onMouseDown={onDragStart} style={{
            padding: '10px 14px', background: 'linear-gradient(135deg, #A855F7, #EC4899)',
            color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none',
          }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>🤖 AI 设计助手</span>
            <button onClick={() => setOpen(false)} style={{ border: 0, background: 'none', color: '#fff', cursor: 'pointer', fontSize: 16 }}>✕</button>
          </div>

          <div ref={listRef} style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
            {msgs.length === 0 && (
              <div style={{ textAlign: 'center', color: '#999', fontSize: 11, padding: 20, lineHeight: 1.6 }}>
                💡 我是你的人设和场景设计助手<br/><br/>
                试试问我：<br/>
                "帮我写一个调酒师的人设，夏威夷本地人"<br/>
                "给黄昏酒吧场景写一段氛围旁白"<br/>
                "设计这个场景的对话状态机"
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} style={{ marginBottom: 8, textAlign: m.role === 'user' ? 'right' : 'left' }}>
                <div style={{
                  display: 'inline-block', maxWidth: '85%', padding: '8px 12px',
                  borderRadius: m.role === 'user' ? '12px 4px 12px 12px' : '4px 12px 12px 12px',
                  background: m.role === 'user' ? '#F3E8FF' : '#f5f5f5',
                  color: m.role === 'user' ? '#7C3AED' : '#333',
                  fontSize: 12, lineHeight: 1.5, textAlign: 'left',
                }}>
                  {m.role === 'user' ? (
                    m.content
                  ) : (
                    <div
                      className="ai-chat-md"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(marked.parse(m.content) as string) }}
                    />
                  )}
                </div>
              </div>
            ))}
            {loading && <div style={{ fontSize: 11, color: '#999' }}>AI 正在思考...</div>}
          </div>

          <div style={{ padding: '8px 10px', borderTop: '1px solid #eee', display: 'flex', gap: 6 }}>
            <input ref={inputRef} value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') send(); }}
              placeholder="问 AI 助手..." disabled={loading}
              style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1px solid #e0e0e0', fontSize: 12, outline: 'none' }} />
            {loading ? (
              <button onClick={cancel}
                style={{ padding: '6px 12px', borderRadius: 8, border: 0, background: '#EF4444', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>停止</button>
            ) : (
              <button onClick={send}
                style={{ padding: '6px 12px', borderRadius: 8, border: 0, background: '#7C3AED', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>发送</button>
            )}
          </div>
          <div onMouseDown={onResizeStart} style={{
            position: 'absolute', right: 0, bottom: 0,
            width: 16, height: 16, cursor: 'nwse-resize',
            background: 'linear-gradient(135deg, transparent 50%, #ddd 50%)',
            borderRadius: '0 0 14px 0',
          }} />
        </div>
      )}
    </>
  );
};
