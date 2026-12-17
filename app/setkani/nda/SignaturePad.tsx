'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Signature drawn with a finger or a mouse. The finished drawing is cropped to the strokes and handed over as a PNG data URL.

type Point = { x: number; y: number };

export default function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<Point | null>(null);
  const length = useRef(0);
  const box = useRef({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
  const [empty, setEmpty] = useState(true);

  const setup = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const rect = c.getBoundingClientRect();
    c.width = Math.round(rect.width * dpr);
    c.height = Math.round(rect.height * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#141414';
    ctx.fillStyle = '#141414';
  }, []);

  const clear = useCallback(() => {
    setup();
    length.current = 0;
    box.current = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    setEmpty(true);
    onChange('');
  }, [onChange, setup]);

  useEffect(() => {
    setup();
    // A rotated phone resizes the pad; the drawing would be distorted, so start again.
    const onResize = () => clear();
    window.addEventListener('orientationchange', onResize);
    return () => window.removeEventListener('orientationchange', onResize);
  }, [setup, clear]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const grow = (p: Point) => {
    const b = box.current;
    b.minX = Math.min(b.minX, p.x);
    b.minY = Math.min(b.minY, p.y);
    b.maxX = Math.max(b.maxX, p.x);
    b.maxY = Math.max(b.maxY, p.y);
  };

  const exportPng = () => {
    const c = canvas.current;
    if (!c) return;
    // Too short to be a signature (a tap or a dot).
    if (length.current < 40) {
      onChange('');
      return;
    }
    const dpr = c.width / c.getBoundingClientRect().width;
    const pad = 6;
    const b = box.current;
    const x = Math.max(0, Math.floor((b.minX - pad) * dpr));
    const y = Math.max(0, Math.floor((b.minY - pad) * dpr));
    const w = Math.min(c.width - x, Math.ceil((b.maxX - b.minX + pad * 2) * dpr));
    const h = Math.min(c.height - y, Math.ceil((b.maxY - b.minY + pad * 2) * dpr));
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')?.drawImage(c, x, y, w, h, 0, 0, w, h);
    onChange(out.toDataURL('image/png'));
  };

  return (
    <div className="sk-sign">
      <canvas
        ref={canvas}
        className="sk-sign-pad"
        aria-label="Pole pro podpis"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const p = pos(e);
          last.current = p;
          grow(p);
          const ctx = e.currentTarget.getContext('2d');
          ctx?.beginPath();
          ctx?.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
          ctx?.fill();
        }}
        onPointerMove={(e) => {
          if (!drawing.current || !last.current) return;
          const ctx = e.currentTarget.getContext('2d');
          const p = pos(e);
          const from = last.current;
          ctx?.beginPath();
          ctx?.moveTo(from.x, from.y);
          ctx?.lineTo(p.x, p.y);
          ctx?.stroke();
          length.current += Math.hypot(p.x - from.x, p.y - from.y);
          last.current = p;
          grow(p);
          if (empty && length.current > 2) setEmpty(false);
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          last.current = null;
          exportPng();
        }}
        onPointerCancel={() => {
          drawing.current = false;
          last.current = null;
          exportPng();
        }}
      />
      <div className="sk-sign-bar">
        <span className="sk-sign-hint">{empty ? 'Podepište se sem prstem nebo myší' : 'Podpis'}</span>
        <button type="button" className="sk-sign-clear" onClick={clear} disabled={empty}>
          Smazat a podepsat znovu
        </button>
      </div>
    </div>
  );
}
