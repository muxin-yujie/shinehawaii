/**
 * 🤖 机器人试玩面板 —— 支持后台运行，关掉弹窗不中断
 */
import React, { useRef, useState, useEffect } from 'react';
import type { SceneElement, Character } from '../../data/types';
import { getApiConfig } from '../../data/ai-generate';
import { PERSONAS } from './personas';
import {
  runBatch, isFullClear, END_REASON_LABEL,
  type EpisodeResult, type TurnLog,
} from './runner';

// ---- 模块级 Session（组件卸载不丢失）----
interface AutoplaySession {
  running: boolean;
  status: string;
  liveLines: string[];
  results: EpisodeResult[];
  stopRef: { current: boolean };
  elemId: string; // 防止切到别的元素时串数据
}
let session: AutoplaySession | null = null;
const listeners = new Set<() => void>();
function notify() { listeners.forEach(fn => fn()); }
function clearSession() { session = null; notify(); }

/** 外部读取：是否有后台任务或结果（给 SceneDirector 显示浮动徽章） */
export function getAutoplaySession(): AutoplaySession | null { return session; }
export function subscribeAutoplaySession(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export const AutoPlayPanel: React.FC<{
  elem: SceneElement;
  character: Character | null;
  sceneContext: string;
  onClose?: () => void;
}> = ({ elem, character, sceneContext, onClose }) => {
  const isModal = !!onClose;
  const [open, setOpen] = useState(isModal);

  // 从模块 session 读取（如果是当前元素）
  const initFromSession = () => {
    if (session && session.elemId === elem.id) return session;
    return null;
  };
  const s = initFromSession();

  const [selected, setSelected] = useState<Set<string>>(new Set(['cooperative']));
  const [episodes, setEpisodes] = useState(3);
  const [maxTurns, setMaxTurns] = useState(12);
  const [running, setRunning] = useState(s?.running ?? false);
  const [status, setStatus] = useState(s?.status ?? '');
  const [liveLines, setLiveLines] = useState<string[]>(s?.liveLines ?? []);
  const [results, setResults] = useState<EpisodeResult[]>(s?.results ?? []);
  const [expanded, setExpanded] = useState<number | null>(null);
  const mountedRef = useRef(true);

  // 订阅模块 session 变化（后台运行时 UI 同步）
  useEffect(() => {
    const unsub = subscribeAutoplaySession(() => {
      if (!mountedRef.current) return;
      const cur = initFromSession();
      if (cur) {
        setRunning(cur.running);
        setStatus(cur.status);
        setLiveLines([...cur.liveLines]);
        setResults([...cur.results]);
      }
    });
    return () => { mountedRef.current = false; unsub(); };
  }, [elem.id]);

  if (elem.type !== 'dialogue') return null;

  const togglePersona = (id: string) => {
    const sel = new Set(selected);
    sel.has(id) ? sel.delete(id) : sel.add(id);
    setSelected(sel);
  };

  const start = async () => {
    if (!getApiConfig()) { alert('请先在顶栏 ⚙️ API 中配置 API Key'); return; }
    if (!character) { alert('请先为该对话元素选择说话角色'); return; }
    const personas = PERSONAS.filter(p => selected.has(p.id));
    if (!personas.length) { alert('至少选择一个玩家画像'); return; }

    const stopRef = { current: false };
    // 创建或复用 session
    if (!session || session.elemId !== elem.id) {
      session = {
        running: true, status: '', liveLines: [], results: [],
        stopRef, elemId: elem.id,
      };
    } else {
      session.running = true;
      session.stopRef = stopRef;
    }
    setRunning(true); setResults([...session.results]); setLiveLines([...session.liveLines]); setExpanded(null);
    notify();

    try {
      await runBatch({
        elem, character, sceneContext, personas,
        config: { episodesPerPersona: episodes, maxTurnsPerEpisode: maxTurns, interTurnDelayMs: 400 },
        shouldStop: () => stopRef.current,
        onStatus: st => {
          if (session) { session.status = st; setStatus(st); notify(); }
        },
        onTurn: (t: TurnLog) => {
          if (session) {
            session.liveLines = [
              ...session.liveLines.slice(-6),
              ...(t.playerEn ? [`🧑 ${t.playerEn}`.slice(0, 90)] : []),
              `🤖 ${t.npcEn}`.slice(0, 90),
            ];
            setLiveLines([...session.liveLines]);
            notify();
          }
        },
        onEpisodeDone: r => {
          if (session) {
            session.results = [...session.results, r];
            setResults([...session.results]);
            notify();
          }
        },
      });
    } catch (e: any) {
      alert('试玩中断: ' + (e?.message || e));
    }
    if (session) { session.running = false; session.status = ''; }
    setRunning(false); setStatus('');
    notify();
  };

  const stop = () => {
    if (session) { session.stopRef.current = true; session.status = '正在停止…'; setStatus(session.status); notify(); }
  };

  const reset = () => {
    if (running) { stop(); }
    clearSession();
    setResults([]); setLiveLines([]); setStatus('');
  };

  const download = () => {
    const keyT = results.flatMap(r => r.turns).filter(t => t.hadKeyLines);
    const phraseDoneT = keyT.filter(t => t.phraseDone);
    const keywordFallback = phraseDoneT.filter(t => t.phraseDoneSource === 'keyword').length;
    const blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      elementId: elem.id, elementName: elem.element_name,
      character: character?.name, totalStages: (elem.states || []).length,
      summary: {
        totalEpisodes: results.length,
        fullClear: results.filter(isFullClear).length,
        avgTurnsPerEpisode: results.length ? (results.reduce((a, r) => a + r.turns.length, 0) / results.length).toFixed(1) : 0,
        totalErrors: results.filter(r => r.endReason === 'error').length,
        keyLineTurns: keyT.length,
        phraseDoneHits: phraseDoneT.length,
        keywordFallbackRate: phraseDoneT.length ? `${((keywordFallback / phraseDoneT.length) * 100).toFixed(0)}%` : 'N/A',
      },
      results,
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `autoplay-${elem.element_name || elem.id}-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  // ---- 聚合统计 ----
  const byPersona = PERSONAS.map(p => {
    const rs = results.filter(r => r.personaId === p.id);
    if (!rs.length) return null;
    return {
      p, n: rs.length,
      full: rs.filter(isFullClear).length,
      avgTurns: rs.reduce((a, r) => a + r.turns.length, 0) / rs.length,
      stageSum: rs.reduce((a, r) => a + r.stagesCompleted, 0),
      stageTot: rs.reduce((a, r) => a + r.totalStages, 0),
      errs: rs.filter(r => r.endReason === 'error').length,
    };
  }).filter(Boolean) as { p: typeof PERSONAS[number]; n: number; full: number; avgTurns: number; stageSum: number; stageTot: number; errs: number }[];

  const keyTurns = results.flatMap(r => r.turns).filter(t => t.hadKeyLines);
  const phraseDoneTurns = keyTurns.filter(t => t.phraseDone);

  const th: React.CSSProperties = { textAlign: 'left', padding: '2px 6px', color: '#999', fontWeight: 600 };
  const td: React.CSSProperties = { padding: '2px 6px', color: '#444' };

  const content = (
    <div style={{ border: '1px solid #E9D5FF', borderRadius: 8, background: '#FDFCFF' }}>
      <div onClick={() => setOpen(!open)}
        style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700, color: 'var(--clr-pos)' }}>
        <span>{open ? '▼' : '▶'}</span> 🤖 机器人试玩
        {running && (
          <span style={{ fontSize: 9, background: 'var(--clr-branch-bg)', color: 'var(--clr-branch-deep)', padding: '0 6px', borderRadius: 99 }}>
            ⏳ 运行中
          </span>
        )}
        {results.length > 0 && (
          <span style={{ fontSize: 9, background: 'var(--clr-pos-bg)', padding: '0 6px', borderRadius: 99 }}>
            {results.filter(isFullClear).length}/{results.length} 全通
          </span>
        )}
        {isModal && <button onClick={e => { e.stopPropagation(); onClose!(); }} style={{ marginLeft: 'auto', border: 'none', background: 'none', color: '#999', cursor: 'pointer', fontSize: 14 }}>✕</button>}
      </div>

      {open && (
        <div style={{ padding: '0 10px 10px' }}>
          {/* 画像选择 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
            {PERSONAS.map(p => (
              <button key={p.id} onClick={() => togglePersona(p.id)} disabled={running}
                style={{
                  padding: '3px 8px', borderRadius: 99, fontSize: 10, cursor: running ? 'default' : 'pointer',
                  border: selected.has(p.id) ? '1px solid #7C3AED' : '1px solid #e0e0e0',
                  background: selected.has(p.id) ? '#F5F3FF' : '#fff',
                  color: selected.has(p.id) ? '#7C3AED' : '#999',
                }}>
                {p.emoji} {p.label}
              </button>
            ))}
          </div>

          {/* 参数 + 启停 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 10, color: '#666' }}>
            <label>每画像
              <input type="number" min={1} max={20} value={episodes} disabled={running}
                onChange={e => setEpisodes(Math.max(1, Math.min(20, +e.target.value || 1)))}
                style={{ width: 36, margin: '0 3px', padding: '1px 3px', border: '1px solid #ddd', borderRadius: 4, fontSize: 10 }} />局
            </label>
            <label>轮数上限
              <input type="number" min={4} max={30} value={maxTurns} disabled={running}
                onChange={e => setMaxTurns(Math.max(4, Math.min(30, +e.target.value || 12)))}
                style={{ width: 36, margin: '0 3px', padding: '1px 3px', border: '1px solid #ddd', borderRadius: 4, fontSize: 10 }} />
            </label>
            {!running ? (
              <button onClick={start}
                style={{ marginLeft: 'auto', padding: '4px 14px', borderRadius: 6, border: 'none', background: '#7C3AED', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                ▶ 开跑
              </button>
            ) : (
              <button onClick={stop}
                style={{ marginLeft: 'auto', padding: '4px 14px', borderRadius: 6, border: '1px solid #DC2626', background: '#FEF2F2', color: '#DC2626', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                ⏹ 停止
              </button>
            )}
            {results.length > 0 && !running && (
              <button onClick={reset}
                style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #ddd', background: '#fff', color: '#999', fontSize: 10, cursor: 'pointer' }}>
                清除
              </button>
            )}
          </div>

          {/* 后台提示 */}
          {running && !open && (
            <div style={{ fontSize: 10, color: 'var(--clr-branch-deep)', background: 'var(--clr-branch-bg)', padding: '4px 8px', borderRadius: 4, marginBottom: 4 }}>
              ⏳ 后台运行中 — {status}
            </div>
          )}

          {/* 实时滚动 */}
          {running && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10, color: 'var(--clr-pos)', fontWeight: 600, marginBottom: 3 }}>⏳ {status}</div>
              <div style={{ background: '#1E1B2E', borderRadius: 6, padding: 8, fontSize: 9.5, fontFamily: 'ui-monospace, monospace', color: '#D4CCF0', lineHeight: 1.6, maxHeight: 120, overflowY: 'auto' }}>
                {liveLines.length ? liveLines.map((l, i) => <div key={i}>{l}</div>) : '连接中…'}
              </div>
            </div>
          )}

          {/* 成绩单 */}
          {results.length > 0 && (
            <>
              <table style={{ width: '100%', fontSize: 10, borderCollapse: 'collapse', marginBottom: 6 }}>
                <thead><tr style={{ borderBottom: '1px solid #eee' }}>
                  <th style={th}>画像</th><th style={th}>局数</th><th style={th}>全通</th>
                  <th style={th}>均轮数</th><th style={th}>阶段</th><th style={th}>异常</th>
                </tr></thead>
                <tbody>
                  {byPersona.map(row => (
                    <tr key={row.p.id} style={{ borderBottom: '1px solid #f5f5f5' }}>
                      <td style={td}>{row.p.emoji} {row.p.label}</td>
                      <td style={td}>{row.n}</td>
                      <td style={{ ...td, color: row.full === row.n ? '#16A34A' : row.full === 0 ? '#DC2626' : '#D97706', fontWeight: 700 }}>{row.full}/{row.n}</td>
                      <td style={td}>{row.avgTurns.toFixed(1)}</td>
                      <td style={td}>{row.stageTot > 0 ? `${row.stageSum}/${row.stageTot}` : '—'}</td>
                      <td style={{ ...td, color: row.errs ? '#DC2626' : '#bbb' }}>{row.errs || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* 汇总 */}
              <div style={{ background: '#F8FAFC', borderRadius: 6, padding: 8, marginBottom: 6, fontSize: 10, display: 'flex', gap: 20 }}>
                <div><span style={{ color: '#999' }}>全通</span> <b style={{ color: 'var(--clr-room)' }}>{results.filter(isFullClear).length}/{results.length}</b></div>
                <div><span style={{ color: '#999' }}>均轮数</span> <b>{results.length ? (results.reduce((a, r) => a + r.turns.length, 0) / results.length).toFixed(1) : '—'}</b></div>
                <div><span style={{ color: '#999' }}>异常</span> <b style={{ color: results.filter(r => r.endReason === 'error').length ? '#DC2626' : '#bbb' }}>{results.filter(r => r.endReason === 'error').length || '0'}</b></div>
                {keyTurns.length > 0 && <div><span style={{ color: '#999' }}>关键句</span> <b style={{ color: 'var(--clr-pos)' }}>{phraseDoneTurns.length}/{keyTurns.length}</b></div>}
              </div>

              {/* 逐局回放 */}
              <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid #f0f0f0', borderRadius: 6 }}>
                {results.map((r, i) => (
                  <div key={i}>
                    <div onClick={() => setExpanded(expanded === i ? null : i)}
                      style={{ padding: '4px 8px', fontSize: 10, cursor: 'pointer', display: 'flex', gap: 6, alignItems: 'center', background: expanded === i ? '#F5F3FF' : '#fff', borderBottom: '1px solid #f7f7f7' }}>
                      <span style={{ color: isFullClear(r) ? '#16A34A' : '#DC2626' }}>{isFullClear(r) ? '●' : '○'}</span>
                      <span style={{ color: '#666' }}>#{i + 1} {PERSONAS.find(p => p.id === r.personaId)?.emoji} {r.personaLabel}</span>
                      <span style={{ color: '#aaa' }}>{r.turns.length}轮 · 阶段{r.stagesCompleted}/{r.totalStages || '—'} · {END_REASON_LABEL[r.endReason]}{r.errorMessage ? ` (${r.errorMessage.slice(0, 30)})` : ''}</span>
                    </div>
                    {expanded === i && (
                      <div style={{ padding: '6px 10px', fontSize: 9.5, lineHeight: 1.7, background: '#FAFAFA', color: '#555' }}>
                        {r.transcript.map((m, j) => (
                          <div key={j}>{m.role === 'player' ? '🧑' : '🤖'} {m.en}</div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button onClick={download} disabled={running}
                style={{ marginTop: 6, width: '100%', padding: 5, borderRadius: 6, border: '1px solid #ddd', background: '#fff', color: '#666', fontSize: 10, cursor: 'pointer' }}>
                💾 下载完整日志 JSON（逐轮判定 / 延迟 / 双检测对比）
              </button>
            </>
          )}

          {!running && !results.length && (
            <div style={{ fontSize: 9.5, color: '#aaa', lineHeight: 1.6 }}>
              选画像 → 开跑。机器人直接驱动真实对话管线（跳过中文翻译省钱）。建议首跑：🤐沉默型×1 验证流程，再 😊配合型×3 测基线。
              <br />💡 关掉弹窗不会中断运行，结果保留在后台。
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div className="modal-overlay" onClick={onClose} style={{ zIndex: 600 }}>
        <div onClick={e => e.stopPropagation()} style={{ maxWidth: 520, maxHeight: '80vh', overflowY: 'auto', margin: '60px auto' }}>
          {content}
        </div>
      </div>
    );
  }

  return content;
};
