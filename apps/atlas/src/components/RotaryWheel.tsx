import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detentAudio } from '../utils/detentAudio';
import {
  computeArcGeometry,
  computeArcSlot,
  shortestCircularDelta,
  stepSpring,
  wrapIndex
} from '../utils/wheelMath';

export interface WheelItem {
  id: string;
  label: string;
  sublabel: string;
  badge: string;
  accentColor: string;
  alertFlag?: boolean;
}

interface RotaryWheelProps {
  items: WheelItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  spinNonce: number;
  onSpinningChange?: (spinning: boolean) => void;
  reducedMotion: boolean;
  emptyMessage: string;
  resetLabel: string;
  onResetFilters?: () => void;
}

export const RotaryWheel: React.FC<RotaryWheelProps> = ({
  items,
  selectedId,
  onSelect,
  spinNonce,
  onSpinningChange,
  reducedMotion,
  emptyMessage,
  resetLabel,
  onResetFilters
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 420, height: 680 });

  const count = items.length;
  const selectedIndex = useMemo(() => {
    const idx = items.findIndex((item) => item.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [items, selectedId]);

  // Continuous unwrapped wheel angle in "item index" units
  const posRef = useRef<number>(selectedIndex);
  const velRef = useRef<number>(0);
  const targetRef = useRef<number>(selectedIndex);
  const lastIntegerRef = useRef<number>(Math.round(selectedIndex));
  const spinningRef = useRef<boolean>(false);
  const dragRef = useRef<{ active: boolean; startY: number; startPos: number; moved: boolean }>({
    active: false,
    startY: 0,
    startPos: 0,
    moved: false
  });
  const wheelAccumRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastSpinNonceRef = useRef<number>(spinNonce);

  const [renderPos, setRenderPos] = useState<number>(selectedIndex);

  // Measure container dynamically so the SVG arc fits any viewport height cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      if (count === 0) {
        rafRef.current = null;
        return;
      }

      if (dragRef.current.active) {
        setRenderPos(posRef.current);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      // Critically damped spring when gliding; slightly softer during big spin for tactile ease-out
      const isSpinning = spinningRef.current;
      const stiffness = reducedMotion ? 420 : isSpinning ? 68 : 165;
      const damping = reducedMotion ? 42 : isSpinning ? 16.5 : 25.8;

      const next = stepSpring(
        { position: posRef.current, velocity: velRef.current },
        targetRef.current,
        stiffness,
        damping,
        dt
      );
      posRef.current = next.position;
      velRef.current = next.velocity;

      const currentInt = Math.round(posRef.current);
      if (currentInt !== lastIntegerRef.current) {
        lastIntegerRef.current = currentInt;
        detentAudio.playTick(Math.abs(velRef.current));
      }

      const settled =
        Math.abs(posRef.current - targetRef.current) < 0.0025 &&
        Math.abs(velRef.current) < 0.015;

      if (settled) {
        posRef.current = targetRef.current;
        velRef.current = 0;
        if (spinningRef.current) {
          spinningRef.current = false;
          onSpinningChange?.(false);
        }
        setRenderPos(posRef.current);
        rafRef.current = null;
        return;
      }

      setRenderPos(posRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [count, onSpinningChange, reducedMotion]);

  // Sync external selectedId changes (map click, arrow keys, criterion reorder, typeahead, mode switch)
  const prevCountRef = useRef<number>(count);
  useEffect(() => {
    if (count === 0) return;
    const countChanged = prevCountRef.current !== count;
    prevCountRef.current = count;
    const currentWrapped = wrapIndex(Math.round(targetRef.current), count);
    if (countChanged || currentWrapped !== selectedIndex) {
      const delta = shortestCircularDelta(currentWrapped, selectedIndex, count);
      const nextTarget = countChanged ? selectedIndex : Math.round(targetRef.current) + delta;
      targetRef.current = nextTarget;
      // Snap cleanly on view/filter list-size changes or long programmatic jumps (> 12 slots)
      if (reducedMotion || countChanged || Math.abs(delta) > 12) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        spinningRef.current = false;
        posRef.current = nextTarget;
        velRef.current = 0;
        lastIntegerRef.current = Math.round(nextTarget);
        setRenderPos(nextTarget);
      } else {
        ensureLoop();
      }
    }
  }, [selectedIndex, count, reducedMotion, ensureLoop]);

  // Trigger lively momentum spin when spinNonce increments
  useEffect(() => {
    if (spinNonce === lastSpinNonceRef.current) return;
    lastSpinNonceRef.current = spinNonce;
    if (count <= 1) return;

    detentAudio.unlock();
    const minSteps = Math.max(8, Math.min(14, count));
    const extra = Math.floor(Math.random() * Math.max(6, count));
    let stepCount = minSteps + extra;
    // Guarantee we land on a different item than the current one
    if (stepCount % count === 0) stepCount += 1;

    const nextTarget = Math.round(posRef.current) + stepCount;
    targetRef.current = nextTarget;
    const landingIdx = wrapIndex(nextTarget, count);
    const landingItem = items[landingIdx];

    if (reducedMotion) {
      posRef.current = nextTarget;
      velRef.current = 0;
      lastIntegerRef.current = nextTarget;
      setRenderPos(nextTarget);
      detentAudio.playTick(2);
      if (landingItem) onSelect(landingItem.id);
      return;
    }

    spinningRef.current = true;
    onSpinningChange?.(true);
    velRef.current = Math.max(velRef.current, 14 + Math.random() * 6);
    ensureLoop();
    if (landingItem) {
      onSelect(landingItem.id);
    }
  }, [spinNonce, count, items, onSelect, onSpinningChange, reducedMotion, ensureLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      detentAudio.unlock();
      const nextTarget = Math.round(targetRef.current) + delta;
      targetRef.current = nextTarget;
      const landing = items[wrapIndex(nextTarget, count)];
      if (landing) onSelect(landing.id);
      if (reducedMotion) {
        posRef.current = nextTarget;
        velRef.current = 0;
        lastIntegerRef.current = nextTarget;
        setRenderPos(nextTarget);
        detentAudio.playTick(1);
      } else {
        ensureLoop();
      }
    },
    [count, items, onSelect, reducedMotion, ensureLoop]
  );

  // Mouse wheel scrolling directly rotates the dial smoothly
  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (count <= 1) return;
      event.preventDefault();
      detentAudio.unlock();
      wheelAccumRef.current += event.deltaY;
      const threshold = 42;
      if (Math.abs(wheelAccumRef.current) >= threshold) {
        const steps = Math.trunc(wheelAccumRef.current / threshold);
        wheelAccumRef.current -= steps * threshold;
        stepBy(steps);
      }
    },
    [count, stepBy]
  );

  // Pointer drag on the wheel stage
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1 || event.button !== 0) return;
    // Allow direct button clicks to run smoothly unless dragged > 6px
    detentAudio.unlock();
    dragRef.current = {
      active: true,
      startY: event.clientY,
      startPos: posRef.current,
      moved: false
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || count <= 1) return;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dy) > 6) {
      dragRef.current.moved = true;
    }
    if (!dragRef.current.moved) return;

    const nextPos = dragRef.current.startPos - dy / 44;
    posRef.current = nextPos;
    targetRef.current = Math.round(nextPos);
    const currentInt = Math.round(nextPos);
    if (currentInt !== lastIntegerRef.current) {
      lastIntegerRef.current = currentInt;
      detentAudio.playTick(3);
      const liveItem = items[wrapIndex(currentInt, count)];
      if (liveItem) onSelect(liveItem.id);
    }
    setRenderPos(nextPos);
  };

  const finishDrag = () => {
    if (!dragRef.current.active) return;
    const wasDragged = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (wasDragged && count > 0) {
      const snapped = Math.round(posRef.current);
      targetRef.current = snapped;
      const landing = items[wrapIndex(snapped, count)];
      if (landing) onSelect(landing.id);
      ensureLoop();
    }
  };

  const handlePillClick = (offsetIndex: number, item: WheelItem) => {
    if (dragRef.current.moved) return;
    detentAudio.unlock();
    const nextTarget = Math.round(renderPos) + offsetIndex;
    targetRef.current = nextTarget;
    onSelect(item.id);
    if (reducedMotion) {
      posRef.current = nextTarget;
      velRef.current = 0;
      lastIntegerRef.current = nextTarget;
      setRenderPos(nextTarget);
      detentAudio.playTick(1.2);
    } else {
      ensureLoop();
    }
  };

  const geom = useMemo(() => computeArcGeometry(size.width, size.height), [size.width, size.height]);

  // Visible window of slots around the continuous renderPos
  const visibleSlots = useMemo(() => {
    if (count === 0) return [];
    const centerInt = Math.round(renderPos);
    const halfSpan = Math.min(8, Math.max(5, Math.floor(count / 2)));
    const slots: Array<{
      slotKey: string;
      item: WheelItem;
      offsetFromCenter: number;
      integerOffset: number;
      isCentered: boolean;
    }> = [];

    // Avoid duplicate rendering when filtered list is tiny (< 9 items)
    if (count <= 9) {
      for (let idx = 0; idx < count; idx++) {
        const delta = shortestCircularDelta(renderPos, idx, count);
        slots.push({
          slotKey: items[idx].id,
          item: items[idx],
          offsetFromCenter: delta,
          integerOffset: Math.round(delta),
          isCentered: Math.abs(delta) < 0.45
        });
      }
      return slots;
    }

    for (let k = -halfSpan; k <= halfSpan; k++) {
      const virtualIdx = centerInt + k;
      const wrapped = wrapIndex(virtualIdx, count);
      const offsetFromCenter = virtualIdx - renderPos;
      slots.push({
        slotKey: `${virtualIdx}-${items[wrapped].id}`,
        item: items[wrapped],
        offsetFromCenter,
        integerOffset: k,
        isCentered: Math.abs(offsetFromCenter) < 0.45
      });
    }
    return slots;
  }, [count, items, renderPos]);

  // Hydrographic degree ticks along the wheel rim
  const rimTicks = useMemo(() => {
    const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    const fracOffset = renderPos - Math.floor(renderPos);
    for (let deg = -44; deg <= 44; deg += 2) {
      const shiftedDeg = deg - fracOffset * geom.stepDeg;
      const rad = (shiftedDeg * Math.PI) / 180;
      const major = Math.abs(deg) % 10 === 0;
      const innerR = geom.radius - (major ? 14 : 7);
      const outerR = geom.radius;
      ticks.push({
        x1: geom.cx + innerR * Math.cos(rad),
        y1: geom.cy + innerR * Math.sin(rad),
        x2: geom.cx + outerR * Math.cos(rad),
        y2: geom.cy + outerR * Math.sin(rad),
        major
      });
    }
    return ticks;
  }, [geom, renderPos]);

  if (count === 0) {
    return (
      <div className="wheel-empty" ref={containerRef}>
        <p>{emptyMessage}</p>
        {onResetFilters && (
          <button type="button" className="btn-outline" onClick={onResetFilters}>
            {resetLabel}
          </button>
        )}
      </div>
    );
  }

  const apexX = geom.cx + geom.radius;

  return (
    <div
      ref={containerRef}
      className="rotary-wheel"
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onPointerLeave={finishDrag}
      role="listbox"
      aria-label="Atlas rotary selector"
      tabIndex={0}
    >
      {/* Hydrographic SVG Dial Plate */}
      <svg
        className="rotary-svg"
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        aria-hidden="true"
      >
        {/* Subtle secondary inner calibration arc */}
        <circle
          cx={geom.cx}
          cy={geom.cy}
          r={geom.radius - 20}
          fill="none"
          stroke="var(--rule)"
          strokeWidth="1"
          strokeDasharray="2 5"
          opacity="0.7"
        />
        {/* Primary outer brass/slate instrument rim */}
        <circle
          cx={geom.cx}
          cy={geom.cy}
          r={geom.radius}
          fill="var(--ground)"
          fillOpacity="0.45"
          stroke="var(--rule-strong)"
          strokeWidth="1.25"
        />
        {/* Moving degree ticks */}
        {rimTicks.map((t, i) => (
          <line
            key={i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? 'var(--ink-muted)' : 'var(--rule-strong)'}
            strokeWidth={t.major ? 1.2 : 0.8}
            opacity={t.major ? 0.65 : 0.45}
          />
        ))}
        {/* Crisp horizontal alignment hairline */}
        <line
          x1={0}
          y1={geom.cy}
          x2={size.width}
          y2={geom.cy}
          stroke="var(--cobalt)"
          strokeWidth="1"
          opacity="0.32"
        />
        {/* Precision indicator ring + vermilion datum dot */}
        <circle
          cx={apexX}
          cy={geom.cy}
          r="9"
          fill="var(--surface)"
          stroke="var(--vermilion)"
          strokeWidth="1.25"
        />
        <circle cx={apexX} cy={geom.cy} r="4" fill="var(--vermilion)" />
      </svg>

      {/* Radially angled tactile item pills */}
      <div className="rotary-pills-layer">
        {visibleSlots.map(({ slotKey, item, offsetFromCenter, integerOffset, isCentered }) => {
          const tr = computeArcSlot(offsetFromCenter, geom);
          if (!tr.visible) return null;

          return (
            <button
              key={slotKey}
              type="button"
              role="option"
              aria-selected={isCentered}
              className={`wheel-pill ${isCentered ? 'is-active' : ''}`}
              onClick={() => handlePillClick(integerOffset, item)}
              style={{
                transform: `translate3d(${tr.x + 18}px, ${tr.y}px, 0) translateY(-50%) rotate(${tr.angleDeg.toFixed(
                  2
                )}deg) scale(${tr.scale.toFixed(3)})`,
                opacity: tr.opacity
              }}
            >
              <span
                className="wheel-pill-swatch"
                style={{ backgroundColor: item.alertFlag ? 'var(--vermilion)' : item.accentColor }}
                aria-hidden="true"
              />
              <span className="wheel-pill-main">
                <span className="wheel-pill-label">{item.label}</span>
                {isCentered && <span className="wheel-pill-sub">{item.sublabel}</span>}
              </span>
              <span className="wheel-pill-badge">{item.badge}</span>
            </button>
          );
        })}
      </div>

      {/* Mobile compact tactile strip (hidden on desktop via CSS) */}
      <div className="mobile-wheel-strip">
        <button
          type="button"
          className="mobile-step-btn"
          onClick={() => stepBy(-1)}
          aria-label="Previous"
        >
          −
        </button>
        <div className="mobile-current-pill">
          <span
            className="wheel-pill-swatch"
            style={{
              backgroundColor: items[selectedIndex]?.alertFlag
                ? 'var(--vermilion)'
                : items[selectedIndex]?.accentColor
            }}
          />
          <div className="mobile-current-text">
            <strong>{items[selectedIndex]?.label}</strong>
            <span>{items[selectedIndex]?.sublabel}</span>
          </div>
          <span className="wheel-pill-badge">{items[selectedIndex]?.badge}</span>
        </div>
        <button
          type="button"
          className="mobile-step-btn"
          onClick={() => stepBy(1)}
          aria-label="Next"
        >
          +
        </button>
      </div>
    </div>
  );
};
