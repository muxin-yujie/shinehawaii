import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { marked } from 'marked';
import { sendToCouncil, readFileAsText, type UploadedFile, type CouncilMessage } from './councilApi';

// ═══════════════ LT Design Tokens ═══════════════

const T = {
  pink: '#EC4899', pinkSoft: '#F472B6', pinkDeep: '#DB2777',
  pinkTint: 'rgba(236,72,153,0.06)', pinkLine: 'rgba(236,72,153,0.18)',
  gold: '#C08A2D', goldTint: 'rgba(192,138,45,0.07)', goldLine: 'rgba(192,138,45,0.18)',
  coral: '#E85C4A',
  turquoise: '#1FA99A', turquoiseTint: 'rgba(31,169,154,0.08)', turquoiseLine: 'rgba(31,169,154,0.20)',
  canvas: '#FBF1E9', surface: '#FFFCF8',
  text: '#43222F', textMid: '#6A3F4D', textMuted: '#8A5F6A', textFaint: '#A8838E',
  headerGrad: 'linear-gradient(120deg, #F25BA0 0%, #EC4899 55%, #DB2777 100%)',
  glowPink: '0 4px 14px rgba(236,72,153,0.28)',
};

// ═══════════════ Role config ═══════════════

type RoleKey = 'user' | 'secretary' | 'architect' | 'engineer';

const ROLE: Record<RoleKey, { emoji: string; label: string; color: string; tint: string; line: string }> = {
  user:      { emoji: '👤', label: '你', color: T.coral, tint: 'rgba(232,92,74,0.07)', line: 'rgba(232,92,74,0.18)' },
  secretary: { emoji: '📋', label: '秘书', color: T.pink, tint: T.pinkTint, line: T.pinkLine },
  architect: { emoji: '🏛️', label: '架构师', color: T.turquoise, tint: T.turquoiseTint, line: T.turquoiseLine },
  engineer:  { emoji: '⚙️', label: '工程师', color: T.gold, tint: T.goldTint, line: T.goldLine },
};

// ═══════════════ Markdown renderer ═══════════════

function MdBlock({ content }: { content: string }) {
  const html = useMemo(() => {
    if (!content?.trim()) return '';
    try {
      return marked.parse(content, { breaks: true, gfm: true }) as string;
    } catch { return ''; }
  }, [content]);

  if (!html) {
    return (
      <pre style={{ fontSize: 13, lineHeight: 1.7, color: T.textMid, whiteSpace: 'pre-wrap', fontFamily: 'inherit', margin: 0 }}>
        {content || <span style={{ color: T.textFaint, fontStyle: 'italic' }}>(空)</span>}
      </pre>
    );
  }

  return (
    <div
      className="council-md"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// ═══════════════ Main ═══════════════

export function CouncilApp() {
  const [messages, setMessages] = useState<CouncilMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight); }, [messages]);

  // ── Files ──

  const addFiles = useCallback(async (fl: FileList | File[]) => {
    const ok = Array.from(fl).filter(f => /\.(md|txt|json|js|tsx?|css|html|ya?ml|xml|csv)$/i.test(f.name));
    if (!ok.length) return;
    const res = await Promise.all(ok.map(f => readFileAsText(f).catch(() => null)));
    setFiles(prev => [...prev, ...res.filter(Boolean) as UploadedFile[]]);
  }, []);

  const removeFile = useCallback((n: string) => setFiles(prev => prev.filter(f => f.name !== n)), []);
  const clearFiles = useCallback(() => setFiles([]), []);

  function handleDragOver(e: React.DragEvent) { e.preventDefault(); setDragOver(true); }
  function handleDragLeave(e: React.DragEvent) { e.preventDefault(); setDragOver(false); }
  function handleDrop(e: React.DragEvent) { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); }

  // ── Send ──

  const ROLES_SEQ: Array<Exclude<RoleKey, 'user'>> = ['secretary', 'architect', 'engineer'];

  async function handleSend() {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');

    const userMsg: CouncilMessage = { role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      let history = [...messages, userMsg];

      for (const role of ROLES_SEQ) {
        // 每次请求带上最新的历史（包含前面角色的回复）
        const res = await sendToCouncil({
          topic: text,
          history,
          files: files.length > 0 ? files : undefined,
          targetRole: role,
        });
        const reply = res.messages[0];
        if (reply) {
          setMessages(prev => [...prev, reply]);
          history = [...history, reply];
        }
      }
    } catch (e: any) {
      setMessages(prev => [...prev, { role: 'secretary', content: `❌ ${e.message}` }]);
    }
    setLoading(false);
  }

  function handleNewSession() {
    setMessages([]);
    setFiles([]);
    setInput('');
    setLoading(false);
  }

  // ═══════════════ Render ═══════════════

  const hasContent = messages.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: T.canvas }}>
      {/* Header */}
      <div style={{
        height: 52, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: T.headerGrad, color: '#fff', flexShrink: 0, zIndex: 10,
        boxShadow: '0 4px 18px rgba(219,39,119,0.22)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 17 }}>🌺</span>
          <span style={{ fontFamily: 'var(--f-display), "Playfair Display", Georgia, serif', fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', fontStyle: 'italic' }}>项目圆桌</span>
          <span style={{ fontSize: 9, opacity: 0.72, letterSpacing: '0.18em', fontFamily: 'var(--f-mono), "Barlow Condensed", "Arial Narrow", sans-serif', fontWeight: 600, textTransform: 'uppercase' }}>LT</span>
        </div>
        <button onClick={handleNewSession} style={{
          border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.12)', color: '#fff',
          fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: '5px 14px', borderRadius: 999,
          fontFamily: 'var(--f-mono), "Barlow Condensed", "Arial Narrow", sans-serif', letterSpacing: '0.04em',
        }}>新会议</button>
      </div>

      {/* File drop zone */}
      <div
        onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
        onClick={() => fileRef.current?.click()}
        style={{
          margin: hasContent ? '0 16px' : '16px 16px 0',
          padding: hasContent ? '6px 12px' : '18px 16px',
          border: `2px dashed ${dragOver ? T.pinkSoft : 'rgba(150,110,95,0.22)'}`,
          borderRadius: hasContent ? 10 : 14, flexShrink: 0,
          background: dragOver ? T.pinkTint : 'rgba(255,253,250,0.6)',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
          minHeight: hasContent ? 36 : 'auto',
          transition: 'all 0.2s',
        }}
      >
        <input ref={fileRef} type="file" multiple accept=".md,.txt,.json,.js,.ts,.tsx,.css,.html,.yml,.yaml,.csv"
          style={{ display: 'none' }}
          onChange={e => { if (e.target.files?.length) addFiles(e.target.files); e.target.value = ''; }}
        />
        {files.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.textFaint, fontSize: 12, width: '100%', justifyContent: 'center' }}>
            <span style={{ fontSize: 18 }}>📎</span>
            <span>拖拽文件，或<span style={{ color: T.pink, fontWeight: 600 }}>点击选择</span>（.md / .txt / .json / .ts …）</span>
          </div>
        ) : (
          <>
            <span style={{ fontSize: 13 }}>📎</span>
            {files.map(f => (
              <span key={f.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: T.pinkTint, border: `1px solid ${T.pinkLine}`, fontSize: 11, color: T.textMid, fontWeight: 500 }}>
                {f.name}
                <span onClick={e => { e.stopPropagation(); removeFile(f.name); }} style={{ cursor: 'pointer', color: T.textFaint, fontSize: 13, lineHeight: 1 }} title="移除">×</span>
              </span>
            ))}
            {files.length > 1 && <span onClick={e => { e.stopPropagation(); clearFiles(); }} style={{ cursor: 'pointer', fontSize: 10, color: T.textFaint, textDecoration: 'underline' }}>清空全部</span>}
            <span style={{ fontSize: 10, color: T.textFaint }}>（点击更换）</span>
          </>
        )}
      </div>

      {/* Chat */}
      <div ref={chatRef} style={{ flex: 1, overflowY: 'auto', padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!hasContent && !loading && (
          <div style={{ textAlign: 'center', padding: '50px 20px', color: T.textMuted }}>
            <div style={{ fontSize: 44, marginBottom: 10 }}>🏛️</div>
            <p style={{ fontSize: 14, fontWeight: 600, color: T.textMid, marginBottom: 4 }}>欢迎来到项目圆桌</p>
            <p style={{ fontSize: 11, lineHeight: 1.6 }}>发起议题，秘书、架构师、工程师依次给出判断<br />可上传 .md 文件让讨论围绕文件展开</p>
          </div>
        )}

        {messages.map((msg, i) => {
          const cfg = ROLE[msg.role] || ROLE.user;
          const isUser = msg.role === 'user';
          return (
            <div key={i} style={{ display: 'flex', gap: 10, flexDirection: isUser ? 'row-reverse' : 'row', animation: 'dPop 0.35s cubic-bezier(0.34,1.56,0.64,1)' }}>
              <div style={{ width: 32, height: 32, borderRadius: 12, flexShrink: 0, background: cfg.tint, border: `1px solid ${cfg.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, marginTop: 2 }}>
                {cfg.emoji}
              </div>
              <div style={{ maxWidth: '78%', minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: cfg.color, marginBottom: 3, textAlign: isUser ? 'right' : 'left', fontFamily: 'var(--f-mono), "Barlow Condensed", "Arial Narrow", sans-serif', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  {cfg.label}
                </div>
                <div style={{
                  padding: '12px 16px', borderRadius: 14,
                  background: isUser ? T.pinkTint : T.surface,
                  border: `1px solid ${isUser ? T.pinkLine : 'rgba(150,110,95,0.14)'}`,
                  boxShadow: isUser ? 'none' : '0 2px 8px rgba(74,40,50,0.04)',
                  color: T.textMid, fontSize: 13, lineHeight: 1.75,
                }}>
                  {isUser ? (
                    <span style={{ color: T.text, whiteSpace: 'pre-wrap' }}>{msg.content}</span>
                  ) : (
                    <MdBlock content={msg.content} />
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {loading && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0' }}>
            <div style={{ width: 32, height: 32, borderRadius: 12, background: T.pinkTint, border: `1px solid ${T.pinkLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>📋</div>
            <span style={{ fontSize: 12, color: T.textFaint }}>圆桌讨论中…</span>
          </div>
        )}
      </div>

      {/* Input */}
      <div style={{
        padding: '12px 20px', borderTop: '1px solid rgba(150,110,95,0.14)',
        background: 'rgba(255,253,250,0.8)', flexShrink: 0,
        display: 'flex', gap: 10, alignItems: 'center',
      }}>
        <input
          value={input} onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="发起议题，或追问、反驳、要求展开…"
          disabled={loading}
          style={{
            flex: 1, height: 42, padding: '0 18px', borderRadius: 999,
            border: `1px solid ${T.pinkLine}`, background: 'rgba(255,253,250,0.85)',
            fontSize: 13, color: T.text, outline: 'none', fontFamily: 'inherit',
            transition: 'border-color 0.2s, box-shadow 0.2s',
          }}
        />
        <button onClick={handleSend} disabled={loading || !input.trim()} style={{
          height: 42, padding: '0 24px', borderRadius: 999, border: 'none',
          background: (loading || !input.trim()) ? 'rgba(200,180,190,0.3)' : `linear-gradient(135deg, ${T.pinkSoft}, ${T.pinkDeep})`,
          color: '#fff', fontSize: 13, fontWeight: 600,
          cursor: (loading || !input.trim()) ? 'not-allowed' : 'pointer',
          boxShadow: (loading || !input.trim()) ? 'none' : T.glowPink,
          fontFamily: 'var(--f-mono), "Barlow Condensed", "Arial Narrow", sans-serif', letterSpacing: '0.04em',
        }}>发送</button>
      </div>
    </div>
  );
}
