import React, { useCallback, useEffect, useRef, useState } from "react";
import Screen from "./Screen";

const MIN_SCALE = 0.1;
const MAX_SCALE = 4;
const FRAME_W = 390 + 768 + 1280 + 32 * 2;
const WORLD_W = FRAME_W + 32 * 2;
const WORLD_H = 1024 + 60;

type Transform = { x: number; y: number; scale: number };
type Point = { x: number; y: number };

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function isToolbar(target: EventTarget | null) {
  return target instanceof Element && !!target.closest(".canvas-toolbar");
}

export default function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [t, setT] = useState<Transform>({ x: 32, y: 32, scale: 1 });
  const tRef = useRef(t);
  tRef.current = t;

  const zoomAt = useCallback((cx: number, cy: number, nextScale: number) => {
    setT((prev) => {
      const s = clamp(nextScale, MIN_SCALE, MAX_SCALE);
      const wx = (cx - prev.x) / prev.scale;
      const wy = (cy - prev.y) / prev.scale;
      return { x: cx - wx * s, y: cy - wy * s, scale: s };
    });
  }, []);

  const fit = useCallback((minReadable = false) => {
    const el = canvasRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const fitAll = Math.min(width / WORLD_W, height / WORLD_H, 1);
    const readable = Math.min(height / WORLD_H, 1);
    const scale = minReadable && fitAll < 0.4 ? Math.max(fitAll, Math.min(readable, 0.55)) : fitAll;
    const worldW = WORLD_W * scale;
    const worldH = WORLD_H * scale;
    setT({
      x: worldW <= width ? (width - worldW) / 2 : 24,
      y: Math.max(24, (height - worldH) / 2),
      scale,
    });
  }, []);

  // Стартовий масштаб — один раз. Зміна розміру вікна (адресний рядок на телефоні)
  // не скидає те, що власник сам намасштабував.
  useEffect(() => {
    fit(true);
  }, [fit]);

  // Жести: пальці (touch), пера й миша (pointer), пінч на тачпаді (wheel).
  // Слухачі — на document у фазі перехоплення, щоб жоден елемент не з'їв подію.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    // Якщо браузер шле touch-події — працюємо з ними, а touch-pointer ігноруємо.
    // Якщо touch-подій немає — той самий пінч працює через pointer-події.
    let useTouch = false;
    const touchPts = new Map<number, Point>();
    const pointerPts = new Map<number, Point>();
    let mouse: Point | null = null;
    let pinchPrev: { dist: number; midX: number; midY: number } | null = null;
    let panPrev: Point | null = null;

    const resetBase = () => {
      pinchPrev = null;
      panPrev = null;
    };

    const apply = (pts: Point[]) => {
      if (pts.length >= 2) {
        panPrev = null;
        const a = pts[0];
        const b = pts[1];
        const next = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
        };
        const prev = pinchPrev;
        pinchPrev = next;
        if (!prev || prev.dist <= 0 || next.dist <= 0) return;
        const rect = el.getBoundingClientRect();
        const factor = next.dist / prev.dist;
        const pmX = prev.midX - rect.left;
        const pmY = prev.midY - rect.top;
        const cmX = next.midX - rect.left;
        const cmY = next.midY - rect.top;
        setT((t0) => {
          const s = clamp(t0.scale * factor, MIN_SCALE, MAX_SCALE);
          const wx = (pmX - t0.x) / t0.scale;
          const wy = (pmY - t0.y) / t0.scale;
          return { x: cmX - wx * s, y: cmY - wy * s, scale: s };
        });
        return;
      }

      pinchPrev = null;
      if (pts.length === 1) {
        const p = pts[0];
        const prev = panPrev;
        panPrev = { x: p.x, y: p.y };
        if (!prev) return;
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        if (dx || dy) {
          setT((t0) => ({ ...t0, x: t0.x + dx, y: t0.y + dy }));
        }
      } else {
        panPrev = null;
      }
    };

    const readTouches = (list: TouchList) => {
      touchPts.clear();
      for (const touch of Array.from(list)) {
        touchPts.set(touch.identifier, { x: touch.clientX, y: touch.clientY });
      }
      return Array.from(touchPts.values());
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isToolbar(e.target)) return;
      if (e.cancelable) e.preventDefault();
      useTouch = true;
      pointerPts.clear();
      mouse = null;
      resetBase();
      apply(readTouches(e.touches));
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isToolbar(e.target)) return;
      if (e.cancelable) e.preventDefault();
      if (!useTouch) return;
      apply(readTouches(e.touches));
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (isToolbar(e.target)) return;
      if (e.cancelable) e.preventDefault();
      if (!useTouch) return;
      resetBase();
      apply(readTouches(e.touches));
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isToolbar(e.target)) return;
      if (e.pointerType === "touch") {
        if (useTouch) return;
        pointerPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        resetBase();
        apply(Array.from(pointerPts.values()));
        return;
      }
      if (e.pointerType === "mouse" && e.button !== 0) return;
      mouse = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        if (useTouch || !pointerPts.has(e.pointerId)) return;
        pointerPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        apply(Array.from(pointerPts.values()));
        return;
      }
      if (!mouse) return;
      const dx = e.clientX - mouse.x;
      const dy = e.clientY - mouse.y;
      mouse = { x: e.clientX, y: e.clientY };
      if (dx || dy) {
        setT((t0) => ({ ...t0, x: t0.x + dx, y: t0.y + dy }));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        if (!pointerPts.delete(e.pointerId)) return;
        resetBase();
        apply(Array.from(pointerPts.values()));
        return;
      }
      mouse = null;
    };

    const onGesture = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };

    const touchOpts: AddEventListenerOptions = { passive: false, capture: true };
    const captureTrue = true;

    document.addEventListener("touchstart", onTouchStart as EventListener, touchOpts);
    document.addEventListener("touchmove", onTouchMove as EventListener, touchOpts);
    document.addEventListener("touchend", onTouchEnd as EventListener, touchOpts);
    document.addEventListener("touchcancel", onTouchEnd as EventListener, touchOpts);
    document.addEventListener("pointerdown", onPointerDown as EventListener, captureTrue);
    document.addEventListener("pointermove", onPointerMove as EventListener, captureTrue);
    document.addEventListener("pointerup", onPointerUp as EventListener, captureTrue);
    document.addEventListener("pointercancel", onPointerUp as EventListener, captureTrue);
    document.addEventListener("gesturestart", onGesture, { passive: false, capture: true });
    document.addEventListener("gesturechange", onGesture, { passive: false, capture: true });
    document.addEventListener("gestureend", onGesture, { passive: false, capture: true });

    return () => {
      document.removeEventListener("touchstart", onTouchStart as EventListener, touchOpts);
      document.removeEventListener("touchmove", onTouchMove as EventListener, touchOpts);
      document.removeEventListener("touchend", onTouchEnd as EventListener, touchOpts);
      document.removeEventListener("touchcancel", onTouchEnd as EventListener, touchOpts);
      document.removeEventListener("pointerdown", onPointerDown as EventListener, captureTrue);
      document.removeEventListener("pointermove", onPointerMove as EventListener, captureTrue);
      document.removeEventListener("pointerup", onPointerUp as EventListener, captureTrue);
      document.removeEventListener("pointercancel", onPointerUp as EventListener, captureTrue);
      document.removeEventListener("gesturestart", onGesture, captureTrue);
      document.removeEventListener("gesturechange", onGesture, captureTrue);
      document.removeEventListener("gestureend", onGesture, captureTrue);
    };
  }, []);

  // Wheel: палець/миша без ctrl — панорама; ctrl/мета (пінч на тачпаді) — масштаб.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (isToolbar(e.target)) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.002);
        zoomAt(e.clientX - rect.left, e.clientY - rect.top, tRef.current.scale * factor);
      } else {
        setT((prev) => ({ ...prev, x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  return (
    <div className="canvas" ref={canvasRef}>
      <div
        className="canvas-grid"
        style={{
          backgroundPosition: `${t.x}px ${t.y}px`,
          backgroundSize: `${24 * t.scale}px ${24 * t.scale}px`,
        }}
      />
      <div
        className="canvas-world"
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.scale})` }}
      >
        <Frame label="Телефон" size="390 × 844" width={390} height={844}>
          <Screen />
        </Frame>
        <Frame label="Планшет" size="768 × 1024" width={768} height={1024}>
          <Screen />
        </Frame>
        <Frame label="Десктоп" size="1280 × 800" width={1280} height={800}>
          <Screen />
        </Frame>
      </div>
      <div className="canvas-toolbar">
        <span className="canvas-zoom">{Math.round(t.scale * 100)}%</span>
        <button type="button" className="canvas-fit" onClick={() => fit(false)}>
          Вписати
        </button>
      </div>
    </div>
  );
}

function Frame({
  label,
  size,
  width,
  height,
  children,
}: {
  label: string;
  size: string;
  width: number;
  height: number;
  children: React.ReactNode;
}) {
  return (
    <div className="canvas-frame">
      <div className="canvas-frame-label">
        <span className="canvas-frame-name">{label}</span>
        <span className="canvas-frame-size">{size}</span>
      </div>
      <div className="frame-box" style={{ width, height }}>
        {children}
      </div>
    </div>
  );
}
