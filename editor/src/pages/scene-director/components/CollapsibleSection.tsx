// scene-director/components/CollapsibleSection.tsx (163–174)
import React from 'react';

export const CollapsibleSection: React.FC<{ title: string; count?: number; children: React.ReactNode }> = ({ title, count, children }) => {
  const [open, setOpen] = React.useState(true);
  return (
    <div style={{ marginBottom: 8 }}>
      <div onClick={() => setOpen(!open)} style={{ padding: '6px 0', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 10, fontWeight: 600, color: '#666' }}>
        <span>{open ? '▼' : '▶'}</span> {title}
        {count !== undefined && count > 0 && <span style={{ fontSize: 8, background: 'var(--clr-pos-bg)', color: 'var(--clr-pos)', padding: '0 6px', borderRadius: 99, marginLeft: 4 }}>{count}</span>}
      </div>
      {open && <div style={{ paddingLeft: 4 }}>{children}</div>}
    </div>
  );
};
