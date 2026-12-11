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
  /** Position in the current ordering ("1", "2"…); omitted for alphabetical lists */
  rank?: string;
  /** Plain-language explanation of the badge, read on hover */
  badgeTitle?: string;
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
  const wheelSettleTimerRef = useRef<number | null>(null);
  const itemsRef = useRef<WheelItem[]>(items);
  itemsRef.current = items;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const lastEmittedIdRef = useRef<string>(selectedId);
  /*
   * Live emission: while the user drags, scrolls or spins, every detent the dial
   * crosses becomes the selection (the dossier follows along). For discrete moves
   * (a click on the map, a link, an arrow key, a click on a row) the dial travels
   * silently to its target, so it can never land on an item it merely passed.
   */
  const liveEmitRef = useRef<boolean>(false);
  /** Ids this dial emitted during the current motion; their echo from the parent is not an external change. */
  const recentEmittedRef = useRef<string[]>([]);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startPos: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startPos: 0,
    lastY: 0,
    lastTime: 0,
    velocity: 0,
    moved: false
  });
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastSpinNonceRef = useRef<number>(spinNonce);

  const [renderPos, setRenderPos] = useState<number>(selectedIndex);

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

  const emitId = useCallback((id: string) => {
    lastEmittedIdRef.current = id;
    recentEmittedRef.current = [...recentEmittedRef.current.slice(-2), id];
    onSelectRef.current(id);
  }, []);

  const emitIndexIfChanged = useCallback(
    (intIdx: number, speed: number) => {
      const currentItems = itemsRef.current;
      if (currentItems.length === 0) return;
      if (intIdx !== lastIntegerRef.current) {
        lastIntegerRef.current = intIdx;
        detentAudio.playTick(speed);
        if (!liveEmitRef.current) return;
        const liveItem = currentItems[wrapIndex(intIdx, currentItems.length)];
        if (liveItem && liveItem.id !== lastEmittedIdRef.current) emitId(liveItem.id);
      }
    },
    [emitId]
  );

  const ensureLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      if (itemsRef.current.length === 0) {
        rafRef.current = null;
        return;
      }

      if (dragRef.current.active) {
        setRenderPos(posRef.current);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      // Critically damped spring: buttery continuous tracking in both directions
      const isSpinning = spinningRef.current;
      const stiffness = reducedMotion ? 480 : isSpinning ? 64 : 195;
      const damping = reducedMotion ? 44 : isSpinning ? 16.0 : 27.9;

      const next = stepSpring(
        { position: posRef.current, velocity: velRef.current },
        targetRef.current,
        stiffness,
        damping,
        dt
      );
      posRef.current = next.position;
      velRef.current = next.velocity;

      emitIndexIfChanged(Math.round(posRef.current), Math.abs(velRef.current));

      const settled =
        Math.abs(posRef.current - targetRef.current) < 0.002 &&
        Math.abs(velRef.current) < 0.012;

      if (settled) {
        posRef.current = targetRef.current;
        velRef.current = 0;
        // Make sure the item the dial rests on is the selection, then end the motion
        const restItem = itemsRef.current[wrapIndex(Math.round(posRef.current), itemsRef.current.length)];
        if (liveEmitRef.current && restItem && restItem.id !== lastEmittedIdRef.current) {
          emitId(restItem.id);
        }
        liveEmitRef.current = false;
        recentEmittedRef.current = [];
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
  }, [emitIndexIfChanged, emitId, onSpinningChange, reducedMotion]);

  // Sync external selectedId changes (map click, arrow keys, criterion reorder, search, mode switch)
  const prevCountRef = useRef<number>(count);
  useEffect(() => {
    if (count === 0) return;
    const countChanged = prevCountRef.current !== count;
    prevCountRef.current = count;
    // The parent echoing an id this dial just emitted is not an external change
    const echoIdx = !countChanged ? recentEmittedRef.current.lastIndexOf(selectedId) : -1;
    const isEcho = echoIdx >= 0;
    lastEmittedIdRef.current = selectedId;
    if (isEcho) {
      recentEmittedRef.current = recentEmittedRef.current.slice(echoIdx + 1);
      return;
    }

    const currentWrapped = wrapIndex(Math.round(targetRef.current), count);
    if (countChanged || currentWrapped !== selectedIndex || spinningRef.current) {
      liveEmitRef.current = false;
      recentEmittedRef.current = [];
      if (spinningRef.current) {
        spinningRef.current = false;
        onSpinningChange?.(false);
      }
      const delta = shortestCircularDelta(currentWrapped, selectedIndex, count);
      const nextTarget = countChanged ? selectedIndex : Math.round(targetRef.current) + delta;
      targetRef.current = nextTarget;
      if (reducedMotion || countChanged || Math.abs(delta) > 12) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        posRef.current = nextTarget;
        velRef.current = 0;
        lastIntegerRef.current = Math.round(nextTarget);
        setRenderPos(nextTarget);
      } else {
        ensureLoop();
      }
    }
  }, [selectedId, selectedIndex, count, reducedMotion, ensureLoop, onSpinningChange]);

  // Trigger lively momentum spin when spinNonce increments
  useEffect(() => {
    if (spinNonce === lastSpinNonceRef.current) return;
    lastSpinNonceRef.current = spinNonce;
    if (count <= 1) return;

    detentAudio.unlock();
    const minSteps = Math.max(9, Math.min(15, count));
    const extra = Math.floor(Math.random() * Math.max(6, Math.min(count, 22)));
    let stepCount = minSteps + extra;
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
      if (landingItem) {
        recentEmittedRef.current = [landingItem.id];
        emitId(landingItem.id);
      }
      return;
    }

    spinningRef.current = true;
    liveEmitRef.current = true;
    onSpinningChange?.(true);
    velRef.current = Math.max(velRef.current, 15 + Math.random() * 6);
    ensureLoop();
  }, [spinNonce, count, items, emitId, onSpinningChange, reducedMotion, ensureLoop]);

  // Attach native non-passive wheel listener for ultra-fluid bi-directional trackpad & mouse-wheel scrolling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheelNative = (event: WheelEvent) => {
      if (itemsRef.current.length <= 1) return;
      event.preventDefault();
      detentAudio.unlock();

      // Normalize pixel/line/page delta cleanly so both mouse wheels and trackpads glide equally in both directions
      let dy = event.deltaY;
      if (event.deltaMode === 1) dy *= 32;
      else if (event.deltaMode === 2) dy *= 240;

      // Clamp extreme single spikes while preserving fluid velocity
      const clampedDy = Math.max(-160, Math.min(160, dy));
      const deltaSlots = clampedDy / 52;

      spinningRef.current = false;
      liveEmitRef.current = true;
      targetRef.current += deltaSlots;
      ensureLoop();

      // Gentle detent settle onto nearest exact slot once scrolling pauses
      if (wheelSettleTimerRef.current !== null) {
        window.clearTimeout(wheelSettleTimerRef.current);
      }
      wheelSettleTimerRef.current = window.setTimeout(() => {
        const snapped = Math.round(targetRef.current);
        targetRef.current = snapped;
        ensureLoop();
      }, 130);
    };

    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheelNative);
      if (wheelSettleTimerRef.current !== null) {
        window.clearTimeout(wheelSettleTimerRef.current);
      }
    };
  }, [ensureLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      detentAudio.unlock();
      spinningRef.current = false;
      liveEmitRef.current = false;
      const nextTarget = Math.round(targetRef.current) + delta;
      targetRef.current = nextTarget;
      const landing = items[wrapIndex(nextTarget, count)];
      if (landing) {
        recentEmittedRef.current = [landing.id];
        emitId(landing.id);
      }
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
    [count, items, emitId, reducedMotion, ensureLoop]
  );

  // Smooth pointer drag with inertial flick in both directions
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1 || event.button !== 0) return;
    detentAudio.unlock();
    spinningRef.current = false;
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startY: event.clientY,
      startPos: posRef.current,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocity: 0,
      moved: false
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || count <= 1) return;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dy) > 5 && !dragRef.current.moved) {
      dragRef.current.moved = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // ignore if pointer capture unavailable
      }
    }
    if (!dragRef.current.moved) return;
    liveEmitRef.current = true;

    const now = performance.now();
    const dt = Math.max(0.008, (now - dragRef.current.lastTime) / 1000);
    const stepDy = event.clientY - dragRef.current.lastY;
    dragRef.current.velocity = -(stepDy / 42) / dt;
    dragRef.current.lastY = event.clientY;
    dragRef.current.lastTime = now;

    const nextPos = dragRef.current.startPos - dy / 42;
    posRef.current = nextPos;
    targetRef.current = nextPos;
    emitIndexIfChanged(Math.round(nextPos), Math.abs(dragRef.current.velocity));
    setRenderPos(nextPos);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasDragged = dragRef.current.moved;
    const releaseVel = Math.max(-18, Math.min(18, dragRef.current.velocity));
    if (dragRef.current.pointerId !== null) {
      try {
        event.currentTarget.releasePointerCapture(dragRef.current.pointerId);
      } catch {
        // ignore
      }
    }
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    dragRef.current.moved = false;
    if (wasDragged && count > 0) {
      // Natural inertial projection + snap to clean integer detent
      const projected = posRef.current + releaseVel * 0.14;
      const snapped = Math.round(projected);
      velRef.current = releaseVel * 0.65;
      targetRef.current = snapped;
      ensureLoop();
    }
  };

  const handlePillClick = (offsetIndex: number, item: WheelItem) => {
    if (dragRef.current.moved) return;
    detentAudio.unlock();
    spinningRef.current = false;
    liveEmitRef.current = false;
    const nextTarget = Math.round(renderPos) + offsetIndex;
    targetRef.current = nextTarget;
    recentEmittedRef.current = [item.id];
    emitId(item.id);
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

  // Wide visible window (halfSpan = 12) so slots always fade smoothly from/to opacity 0.000
  const visibleSlots = useMemo(() => {
    if (count === 0) return [];
    const centerInt = Math.round(renderPos);
    const halfSpan = Math.min(12, Math.max(6, Math.floor(count / 2)));
    const slots: Array<{
      slotKey: string;
      item: WheelItem;
      offsetFromCenter: number;
      integerOffset: number;
      isCentered: boolean;
    }> = [];

    if (count <= 13) {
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

  // Engraved degree ticks along the wheel rim
  const rimTicks = useMemo(() => {
    const ticks: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    const fracOffset = renderPos - Math.floor(renderPos);
    for (let deg = -54; deg <= 54; deg += 2) {
      const shiftedDeg = deg - fracOffset * geom.stepDeg;
      const rad = (shiftedDeg * Math.PI) / 180;
      const major = Math.abs(deg) % 10 === 0;
      const innerR = geom.radius - (major ? 10 : 4.5);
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
          <button type="button" className="btn-text" onClick={onResetFilters}>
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
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      role="listbox"
      aria-label="Atlas rotary selector"
      tabIndex={0}
    >
      <svg
        className="rotary-svg"
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        aria-hidden="true"
      >
        <circle
          cx={geom.cx}
          cy={geom.cy}
          r={geom.radius - 24}
          fill="none"
          stroke="var(--hairline)"
          strokeWidth="0.6"
          opacity="0.7"
        />
        <circle
          cx={geom.cx}
          cy={geom.cy}
          r={geom.radius}
          fill="none"
          stroke="var(--ash)"
          strokeWidth="0.75"
          opacity="0.75"
        />
        {rimTicks.map((t, i) => (
          <line
            key={i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.major ? 'var(--slate)' : 'var(--ash)'}
            strokeWidth={t.major ? 0.8 : 0.5}
            opacity={t.major ? 0.65 : 0.45}
          />
        ))}
        {/* Datum: a hairline from the left edge up to the index dot, then one short
            tick between dot and text. Nothing ever crosses the active label. */}
        <line
          x1={0}
          y1={geom.cy}
          x2={apexX - 7}
          y2={geom.cy}
          stroke="var(--hairline)"
          strokeWidth="0.75"
        />
        <circle cx={apexX} cy={geom.cy} r="3" fill="var(--uguisu)" />
        <line
          x1={apexX + 6}
          y1={geom.cy}
          x2={apexX + 12}
          y2={geom.cy}
          stroke="var(--uguisu)"
          strokeWidth="0.9"
          strokeLinecap="round"
        />
      </svg>

      <div className="rotary-pills-layer">
        {visibleSlots.map(({ slotKey, item, offsetFromCenter, integerOffset, isCentered }) => {
          const tr = computeArcSlot(offsetFromCenter, geom);
          if (!tr.visible || tr.opacity <= 0.005) return null;

          // Smooth continuous visual focus without any font-size or font-family jumps
          const focusProximity = Math.max(0, 1 - Math.abs(offsetFromCenter) * 0.65);

          return (
            <button
              key={slotKey}
              type="button"
              role="option"
              aria-selected={isCentered}
              className={`wheel-pill ${isCentered ? 'is-active' : ''} ${item.alertFlag ? 'is-flagged' : ''}`}
              onClick={() => handlePillClick(integerOffset, item)}
              style={{
                transform: `translate3d(${tr.x + 18}px, ${tr.y}px, 0) translateY(-50%) rotate(${tr.angleDeg.toFixed(
                  2
                )}deg)`,
                opacity: tr.opacity,
                // Continuous ink darkening toward the horizontal datum line
                color: focusProximity > 0.5 ? 'var(--graphite)' : 'var(--slate)'
              }}
            >
              {item.rank && <span className="wheel-pill-rank">{item.rank}</span>}
              <span className="wheel-pill-label">{item.label}</span>
              <span className="wheel-pill-badge" title={item.badgeTitle}>
                {item.badge}
              </span>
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
          ‹
        </button>
        <div
          className={`mobile-current-pill ${items[selectedIndex]?.alertFlag ? 'is-flagged' : ''}`}
        >
          <div className="mobile-current-text">
            <strong>{items[selectedIndex]?.label}</strong>
            <span>
              {items[selectedIndex]?.rank ? `${items[selectedIndex]?.rank} / ${count} · ` : ''}
              {items[selectedIndex]?.sublabel}
            </span>
          </div>
          <span className="wheel-pill-badge" title={items[selectedIndex]?.badgeTitle}>
            {items[selectedIndex]?.badge}
          </span>
        </div>
        <button
          type="button"
          className="mobile-step-btn"
          onClick={() => stepBy(1)}
          aria-label="Next"
        >
          ›
        </button>
      </div>
    </div>
  );
};
