// scene-director/components/RoomConditionEditor.tsx (91–161)
import React from 'react';

export const RoomConditionEditor: React.FC<{
  conditions: any[];
  variableDefinitions: any[];
  onChange: (conds: any[]) => void;
  label?: string;
}> = ({ conditions, variableDefinitions, onChange, label }) => {
  const vars = variableDefinitions || [];
  const update = (i: number, patch: any) => {
    const next = (conditions||[]).map((c: any, j: number) => j === i ? { ...c, ...patch } : c);
    onChange(next);
  };
  const remove = (i: number) => {
    onChange((conditions||[]).filter((_: any, j: number) => j !== i));
  };
  const add = () => {
    const firstVar = vars[0];
    onChange([...(conditions||[]), {
      source: 'room_variable' as const,
      key: firstVar?.key || '',
      operator: 'equals',
      value: firstVar?.type === 'boolean' ? false : firstVar?.type === 'number' ? 0 : '',
    }]);
  };
  const getVarType = (key: string) => vars.find((v: any) => v.key === key)?.type;

  return (
    <div style={{ fontSize: 9 }}>
      {label && <label style={{ fontWeight: 600, color: '#666', display: 'block', marginBottom: 4 }}>{label}</label>}
      {vars.length === 0 && (
        <div style={{ color: '#E53E3E', fontSize: 8, marginBottom: 4 }}>
          ⚠ 当前 Room 还没有变量。请先在 Room 设置中添加变量。
        </div>
      )}
      {(conditions||[]).length === 0 && <p style={{ color: '#ccc', margin: '2px 0', fontSize: 8 }}>无条件 — 始终满足</p>}
      {(conditions||[]).map((c: any, i: number) => {
        const vt = getVarType(c.key);
        return (
          <div key={i} style={{ display: 'flex', gap: 4, alignItems: 'center', marginBottom: 3 }}>
            <span style={{ color: '#999', fontSize: 8 }}>当</span>
            <select value={c.key} onChange={e => {
              const newKey = e.target.value;
              const newType = getVarType(newKey);
              let newVal: any = '';
              if (newType === 'boolean') newVal = false;
              else if (newType === 'number') newVal = 0;
              update(i, { key: newKey, value: newVal });
            }} style={{ fontSize: 9, flex: 1 }}>
              <option value="">选变量</option>
              {vars.map((v: any) => <option key={v.key} value={v.key}>{v.key}</option>)}
            </select>
            <span style={{ color: '#999', fontSize: 8 }}>是</span>
            {vt === 'boolean' ? (
              <select value={String(c.value)} onChange={e => update(i, { value: e.target.value === 'true' })} style={{ fontSize: 9 }}>
                <option value="false">否</option>
                <option value="true">是</option>
              </select>
            ) : vt === 'number' ? (
              <input type="number" value={Number(c.value) || 0} onChange={e => update(i, { value: parseFloat(e.target.value) || 0 })} style={{ width: 60, fontSize: 9 }} />
            ) : (
              <input value={String(c.value || '')} onChange={e => update(i, { value: e.target.value })} style={{ width: 80, fontSize: 9 }} />
            )}
            <button onClick={() => remove(i)} style={{ padding: '0 3px', border: 'none', background: 'none', color: '#E53E3E', cursor: 'pointer', fontSize: 10 }}>✕</button>
          </div>
        );
      })}
      {vars.length > 0 && (
        <button onClick={add} style={{ padding: '2px 8px', fontSize: 9, borderRadius: 4, border: '1px dashed #DDD6FE', background: '#fff', color: '#7C3AED', cursor: 'pointer' }}>+ 添加条件</button>
      )}
    </div>
  );
};
