import React, { useRef, useState, useEffect, useCallback } from 'react'; // already has useEffect
import { removeBackground } from '@imgly/background-removal';

interface CropRect {
  x: number; y: number; w: number; h: number;
}

interface Props {
  onSave: (dataUrl: string) => void;
  onClose: () => void;
  aspectRatio?: number;
  initialImage?: string;
}

export const ImageCropper: React.FC<Props> = ({ onSave, onClose, aspectRatio, initialImage }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [srcImg, setSrcImg] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropRect>({ x: 50, y: 50, w: 200, h: 266 });
  const [dragging, setDragging] = useState<'move' | null>(null);
  const [dragCorner, setDragCorner] = useState<number>(-1); // 0=TL, 1=TR, 2=BL, 3=BR
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [cropBase, setCropBase] = useState<CropRect>({ x: 0, y: 0, w: 0, h: 0 });
  const [previewUrl, setPreviewUrl] = useState('');
  const [scale, setScale] = useState(1);
  const [imgNatural, setImgNatural] = useState({ w: 0, h: 0 });
  const [isRemoving, setIsRemoving] = useState(false);
  const [removeProgress, setRemoveProgress] = useState('');
  const [originalDataUrl, setOriginalDataUrl] = useState(''); // for restore

  const AR = aspectRatio ?? 0; // 0 = free form
  const isFreeForm = !AR;

  // 预加载传入的图片
  useEffect(() => {
    if (initialImage) {
      setOriginalDataUrl(initialImage);
      loadImage(initialImage);
    }
  }, [initialImage]);

  const loadImage = (dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      setSrcImg(img);
      setImgNatural({ w: img.naturalWidth, h: img.naturalHeight });
      const maxW = Math.min(img.naturalWidth, 600);
      const s = maxW / img.naturalWidth;
      setScale(s);
      // Init crop: if free form, use full image; if locked, use AR
      if (isFreeForm) {
        const cw = img.naturalWidth * 0.8;
        const ch = img.naturalHeight * 0.8;
        setCrop({ x: (img.naturalWidth - cw) / 2, y: (img.naturalHeight - ch) / 2, w: cw, h: ch });
      } else {
        const cw = Math.min(280, img.naturalWidth * 0.6);
        const ch = cw / AR;
        const cx = (img.naturalWidth - cw) / 2;
        const cy = (img.naturalHeight - ch) / 2;
        setCrop({ x: cx, y: cy, w: cw, h: ch });
      }
    };
    img.src = dataUrl;
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setOriginalDataUrl(reader.result as string);
      loadImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleFile(file);
  };

  const onFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  // ---- AI Background Removal ----
  const handleRemoveBackground = async () => {
    if (!srcImg) return;
    setIsRemoving(true);
    setRemoveProgress('正在下载 AI 模型（首次约 5-10 秒）...');
    try {
      const dataUrl = srcImg.src;
      // Progress updates
      const blob = await removeBackground(dataUrl, {
        model: 'isnet',
        output: { format: 'image/png' },
        progress: (key: string, current: number, total: number) => {
          const pct = Math.round((current / total) * 100);
          setRemoveProgress(`${key}: ${pct}%`);
        },
      });
      const reader = new FileReader();
      reader.onload = () => {
        loadImage(reader.result as string);
        setIsRemoving(false);
        setRemoveProgress('');
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      console.error('Background removal failed:', err);
      setIsRemoving(false);
      setRemoveProgress('抠图失败，请重试');
    }
  };

  // Restore original image (undo removal)
  const handleRestore = () => {
    if (originalDataUrl) {
      loadImage(originalDataUrl);
    }
  };

  // ---- Canvas Rendering ----
  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !srcImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cw = imgNatural.w * scale;
    const ch = imgNatural.h * scale;
    canvas.width = cw;
    canvas.height = ch;

    // Checkerboard for transparency
    const cs = 8;
    for (let y = 0; y < ch; y += cs) {
      for (let x = 0; x < cw; x += cs) {
        ctx.fillStyle = (Math.floor(x / cs) + Math.floor(y / cs)) % 2 === 0 ? '#e8e8e8' : '#f5f5f5';
        ctx.fillRect(x, y, cs, cs);
      }
    }

    // Draw full image
    ctx.drawImage(srcImg, 0, 0, cw, ch);

    // Dim overlay
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, cw, ch);

    // Clear crop region
    const cx = crop.x * scale;
    const cy = crop.y * scale;
    const cw2 = crop.w * scale;
    const ch2 = crop.h * scale;

    // Redraw checkerboard in crop region, then redraw image fragment
    for (let y = cy; y < cy + ch2; y += cs) {
      for (let x = cx; x < cx + cw2; x += cs) {
        ctx.fillStyle = (Math.floor(x / cs) + Math.floor(y / cs)) % 2 === 0 ? '#d8d8d8' : '#eee';
        ctx.fillRect(x, y, Math.min(cs, cx + cw2 - x), Math.min(cs, cy + ch2 - y));
      }
    }
    ctx.drawImage(srcImg, crop.x, crop.y, crop.w, crop.h, cx, cy, cw2, ch2);

    // Crop border
    ctx.strokeStyle = '#FF4FA3';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.strokeRect(cx, cy, cw2, ch2);
    ctx.setLineDash([]);

    // Corner handles
    const corners = [
      [cx, cy], [cx + cw2, cy], [cx, cy + ch2], [cx + cw2, cy + ch2],
    ];
    corners.forEach(([hx, hy]) => {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#FF4FA3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    // Edge midpoints
    const midpoints = [
      [cx + cw2/2, cy], [cx + cw2/2, cy + ch2],
      [cx, cy + ch2/2], [cx + cw2, cy + ch2/2],
    ];
    midpoints.forEach(([hx, hy]) => {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.strokeStyle = '#FF4FA3';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(hx, hy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }, [srcImg, crop, scale, imgNatural]);

  useEffect(() => { drawCanvas(); }, [drawCanvas]);

  // ---- Mouse & Touch ----
  const getCanvasPos = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: (clientX - rect.left) / scale, y: (clientY - rect.top) / scale };
  };

  const handlePointerDown = (clientX: number, clientY: number) => {
    const pos = getCanvasPos(clientX, clientY);
    const margin = 14 / scale;

    // Check 4 corners first (grab corner to resize freely)
    const corners = [
      { x: crop.x, y: crop.y },
      { x: crop.x + crop.w, y: crop.y },
      { x: crop.x, y: crop.y + crop.h },
      { x: crop.x + crop.w, y: crop.y + crop.h },
    ];
    for (let i = 0; i < corners.length; i++) {
      if (Math.abs(pos.x - corners[i].x) < margin && Math.abs(pos.y - corners[i].y) < margin) {
        setDragging('move');
        setDragCorner(i);
        setDragStart(pos);
        setCropBase({ ...crop });
        return;
      }
    }

    // Also allow resizing from edges (midpoints)
    const midpoints = [
      { x: crop.x + crop.w/2, y: crop.y, corner: 1 },           // top edge → resize like TR
      { x: crop.x + crop.w/2, y: crop.y + crop.h, corner: 3 },  // bottom edge → resize like BR
      { x: crop.x, y: crop.y + crop.h/2, corner: 2 },           // left edge → resize like BL
      { x: crop.x + crop.w, y: crop.y + crop.h/2, corner: 3 },  // right edge → resize like BR
    ];
    for (const mp of midpoints) {
      if (Math.abs(pos.x - mp.x) < margin && Math.abs(pos.y - mp.y) < margin) {
        setDragging('move');
        setDragCorner(mp.corner);
        setDragStart(pos);
        setCropBase({ ...crop });
        return;
      }
    }

    if (pos.x >= crop.x && pos.x <= crop.x + crop.w && pos.y >= crop.y && pos.y <= crop.y + crop.h) {
      setDragging('move');
      setDragCorner(-1);
      setDragStart({ x: pos.x - crop.x, y: pos.y - crop.y });
    }
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!dragging) return;
    const pos = getCanvasPos(clientX, clientY);

    if (dragCorner >= 0) {
      // Resize from corner: anchor opposite corner, move this corner
      const base = cropBase;
      const anchorX = dragCorner === 0 || dragCorner === 2 ? base.x + base.w : base.x;
      const anchorY = dragCorner === 0 || dragCorner === 1 ? base.y + base.h : base.y;

      const dx = pos.x - anchorX;
      const dy = pos.y - anchorY;

      const signX = dragCorner === 0 || dragCorner === 2 ? -1 : 1;
      const signY = dragCorner === 0 || dragCorner === 1 ? -1 : 1;

      let nw: number, nh: number;

      if (isFreeForm) {
        // Free form: width and height independent
        nw = Math.abs(dx);
        nh = Math.abs(dy);
      } else {
        // Locked aspect ratio
        const rawW = signX * dx;
        const rawH = signY * dy;
        if (Math.abs(rawW) / AR >= Math.abs(rawH)) {
          nw = Math.abs(rawW);
          nh = nw / AR;
        } else {
          nh = Math.abs(rawH);
          nw = nh * AR;
        }
      }

      nw = Math.max(20, Math.min(nw, imgNatural.w));
      nh = Math.max(20, Math.min(nh, imgNatural.h));

      const nx = dragCorner === 0 || dragCorner === 2 ? anchorX - nw : anchorX;
      const ny = dragCorner === 0 || dragCorner === 1 ? anchorY - nh : anchorY;

      setCrop({
        x: Math.max(0, Math.min(nx, imgNatural.w - nw)),
        y: Math.max(0, Math.min(ny, imgNatural.h - nh)),
        w: nw,
        h: nh,
      });
    } else {
      // Move entire crop rect
      setCrop(prev => ({
        ...prev,
        x: Math.max(0, Math.min(pos.x - dragStart.x, imgNatural.w - prev.w)),
        y: Math.max(0, Math.min(pos.y - dragStart.y, imgNatural.h - prev.h)),
      }));
    }
  };

  const handlePointerUp = () => { setDragging(null); setDragCorner(-1); };

  // ---- Output ----
  const generatePreview = () => {
    if (!srcImg) return;
    const tmp = document.createElement('canvas');
    tmp.width = crop.w;
    tmp.height = crop.h;
    const ctx = tmp.getContext('2d')!;
    ctx.drawImage(srcImg, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    setPreviewUrl(tmp.toDataURL('image/png'));
  };

  const handleSave = () => {
    if (!srcImg) return;
    const tmp = document.createElement('canvas');
    tmp.width = crop.w;
    tmp.height = crop.h;
    const ctx = tmp.getContext('2d')!;
    ctx.drawImage(srcImg, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
    onSave(tmp.toDataURL('image/png'));
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 780, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ padding: 14, borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ color: 'var(--title)', fontSize: 15 }}>✂️ 图片编辑 · 裁剪 + 抠图</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: 16 }}>
          {!srcImg ? (
            <div className="drop-zone" onDrop={onDrop} onDragOver={e => e.preventDefault()}
              onClick={() => fileRef.current?.click()}>
              <span style={{ fontSize: 40 }}>🖼️</span>
              <p style={{ fontSize: 14, color: 'var(--title)' }}>拖放图片到此处，或点击上传</p>
              <p style={{ fontSize: 11, color: 'var(--muted)' }}>支持 JPG / PNG / WebP · 上传后可裁剪和 AI 抠图</p>
              <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onFilePick} />
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              {/* Cropper */}
              <div style={{ flex: 1, minWidth: 300 }}>
                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                    拖拽移动 · 四角缩放 · {isFreeForm ? '自由比例' : `锁定比例 ${AR}`}
                  </span>
                  <div style={{ flex: 1 }} />
                  <button className="btn btn-ghost btn-sm" onClick={handleRestore}
                    disabled={!originalDataUrl} title="撤销抠图，恢复原图">
                    ↩ 恢复原图
                  </button>
                  <button className="btn btn-sm" onClick={handleRemoveBackground}
                    disabled={isRemoving}
                    style={{
                      background: isRemoving ? '#ccc' : 'linear-gradient(135deg, #A855F7, #EC4899)',
                      color: '#fff', border: 'none', fontWeight: 700,
                    }}>
                    {isRemoving ? '⏳ 抠图中...' : '🤖 AI 抠图'}
                  </button>
                </div>

                {isRemoving && (
                  <div style={{ padding: '6px 10px', marginBottom: 6, background: '#F3E8FF', borderRadius: 6, fontSize: 11, color: '#7C3AED' }}>
                    {removeProgress}
                  </div>
                )}

                <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: '#ddd' }}>
                  <canvas ref={canvasRef}
                    style={{ width: '100%', cursor: dragging ? 'grabbing' : 'default', touchAction: 'none' }}
                    onMouseDown={e => handlePointerDown(e.clientX, e.clientY)}
                    onMouseMove={e => handlePointerMove(e.clientX, e.clientY)}
                    onMouseUp={handlePointerUp}
                    onMouseLeave={handlePointerUp}
                    onTouchStart={e => { e.preventDefault(); const t = e.touches[0]; handlePointerDown(t.clientX, t.clientY); }}
                    onTouchMove={e => { e.preventDefault(); const t = e.touches[0]; handlePointerMove(t.clientX, t.clientY); }}
                    onTouchEnd={e => { e.preventDefault(); handlePointerUp(); }}
                  />
                </div>
                <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => { setSrcImg(null); setPreviewUrl(''); setOriginalDataUrl(''); }}>
                    重新选择
                  </button>
                  <button className="btn btn-pri btn-sm" onClick={generatePreview}>预览裁剪</button>
                </div>
              </div>

              {/* Preview */}
              {previewUrl && (
                <div style={{ width: 180, flexShrink: 0 }}>
                  <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>
                    裁剪预览 ({Math.round(crop.w)}×{Math.round(crop.h)})
                  </p>
                  <div style={{
                    background: 'repeating-conic-gradient(#e8e8e8 0% 25%, #f5f5f5 0% 50%) 50% / 16px 16px',
                    borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)',
                  }}>
                    <img src={previewUrl} alt="preview" style={{ width: '100%', display: 'block' }} />
                  </div>
                  <button className="btn btn-pri btn-sm" style={{ width: '100%', marginTop: 8 }} onClick={handleSave}>
                    确认保存
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
