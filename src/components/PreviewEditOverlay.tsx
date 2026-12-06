import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Trash2, Undo2, X } from 'lucide-react';
import type { BornoProject, SceneItem } from '../types/bornomotion';
import { wrapLines } from '../utils/videoExporter';

interface PreviewEditOverlayProps {
  project: BornoProject;
  sceneIndex: number;
  /** Live preview update (setProject only). */
  onChange: (next: BornoProject) => void;
  /** Persist to server (on drag end / input blur). */
  onCommit: (next: BornoProject) => void;
  onClose: () => void;
}

type TextKind = 'main' | 'arabic' | 'reference';
type Selection = { kind: TextKind } | { kind: 'element'; index: number } | null;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** রেন্ডারারের ডিফল্টের সাথে মিল রাখতে হবে (videoExporter.ts → drawSceneElements)। */
const ELEMENT_DEFAULT_SIZE = 0.14;
const ELEMENT_DEFAULT_Y = 0.32;
const MIN_TOUCH = 44;

const TEXT_LABEL: Record<TextKind, string> = {
  main: 'মূল লেখা',
  arabic: 'আরবি লেখা',
  reference: 'রেফারেন্স',
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function updateScene(
  project: BornoProject,
  sceneIndex: number,
  updater: (s: SceneItem) => SceneItem,
): BornoProject {
  return {
    ...project,
    scenes: project.scenes.map((s, i) => (i === sceneIndex ? updater(s) : s)),
  };
}

/** টাচ-টার্গেট কমপক্ষে ৪৪px রাখতে বাক্স কেন্দ্র ঠিক রেখে বড় করে। */
function withMinTouch(b: Box): Box {
  const width = Math.max(b.width, MIN_TOUCH * 1.6);
  const height = Math.max(b.height, MIN_TOUCH);
  return {
    left: b.left - (width - b.width) / 2,
    top: b.top - (height - b.height) / 2,
    width,
    height,
  };
}

/**
 * ক্যানভাসে লেখা ঠিক যেখানে আঁকা হয় (videoExporter.ts → drawSceneText),
 * এখানে একই সূত্রে প্রতিটি লেখার আসল বাউন্ডিং বক্স বের করা হয়।
 * তাই বাক্স পুরো প্রস্থ জুড়ে নয় — শুধু লেখাটুকু ঘিরে থাকে।
 */
function computeTextBoxes(
  scene: SceneItem,
  fontFamily: string,
  captionEnabled: boolean,
  W: number,
  H: number,
  ctx: CanvasRenderingContext2D,
): Partial<Record<TextKind, Box>> {
  const out: Partial<Record<TextKind, Box>> = {};
  if (W < 10 || H < 10) return out;
  const m = Math.min(W, H);
  const hasArabic = Boolean(scene.arabicText && scene.arabicText.trim());
  const textY =
    typeof scene.textY === 'number' ? clamp(scene.textY, 0.05, 0.95) : null;
  const centerY = textY !== null ? H * textY : captionEnabled ? H * 0.44 : H * 0.5;

  const widest = (rows: string[]) => Math.max(0, ...rows.map((r) => ctx.measureText(r).width));

  // মূল লেখা
  const fontSize = Math.round(m * (hasArabic ? 0.052 : 0.066) * (scene.fontScale ?? 1));
  ctx.font = `700 ${fontSize}px "${fontFamily}", "Noto Sans Bengali", "Amiri", sans-serif`;
  const mainText = scene.onScreenText || scene.title || '';
  const lines = wrapLines(ctx, mainText, W * 0.84);
  const lineH = fontSize * 1.32;
  const startY = (hasArabic ? centerY + fontSize * 0.4 : centerY) - ((lines.length - 1) * lineH) / 2;
  if (lines.length > 0) {
    const w = widest(lines) + 16;
    out.main = withMinTouch({
      left: W / 2 - w / 2,
      top: startY - lineH / 2,
      width: w,
      height: lines.length * lineH,
    });
  } else {
    // লেখা মুছে ফেললেও আবার বসানোর জন্য একটি ছোট খালি বাক্স থাকে
    out.main = withMinTouch({ left: W / 2 - 40, top: startY - lineH / 2, width: 80, height: lineH });
  }

  // আরবি লেখা
  if (hasArabic && scene.arabicText) {
    const arSize = Math.round(m * 0.062);
    ctx.font = `700 ${arSize}px "Amiri", serif`;
    const rows = wrapLines(ctx, scene.arabicText, W * 0.84);
    const rowH = arSize * 1.35;
    const y0 = centerY - arSize * 1.2;
    const w = widest(rows) + 16;
    out.arabic = withMinTouch({
      left: W / 2 - w / 2,
      top: y0 - rowH / 2,
      width: w,
      height: Math.max(1, rows.length) * rowH,
    });
  }

  // রেফারেন্স লেখা
  if (scene.referenceText && scene.referenceText.trim()) {
    const refSize = Math.round(fontSize * 0.52);
    ctx.font = `500 ${refSize}px "${fontFamily}", "Noto Sans Bengali", sans-serif`;
    const w = ctx.measureText(scene.referenceText).width + 16;
    const cy = startY + lines.length * lineH + refSize * 0.4;
    out.reference = withMinTouch({
      left: W / 2 - w / 2,
      top: cy - (refSize * 1.3) / 2,
      width: w,
      height: refSize * 1.3,
    });
  }
  return out;
}

/**
 * প্রিভিউ এডিট মোড — Play-এর পাশের ✎ বোতামে চালু হয়, প্লেব্যাক থামে।
 *
 * ফিক্স:
 *  ১) আর "ডাবল লেখা" নেই: ওভারলের বাক্সে কোনো লেখা আঁকা হয় না, শুধু আউটলাইন।
 *  ২) আর "সব একসাথে সিলেক্ট" নয়: মূল লেখা, আরবি, রেফারেন্স ও প্রতিটি এলিমেন্ট আলাদা বাক্স।
 *  ৩) ওপরের চিপ সারি থেকে যেকোনো লেখা সরাসরি সিলেক্ট করা যায়।
 *  ৪) এলিমেন্ট সাইজের একক রেন্ডারারের সাথে মিলেছে (০.০৫–০.৪)।
 */
export const PreviewEditOverlay: React.FC<PreviewEditOverlayProps> = ({
  project,
  sceneIndex,
  onChange,
  onCommit,
  onClose,
}) => {
  const scene: SceneItem | undefined = project.scenes[sceneIndex];
  const containerRef = useRef<HTMLDivElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const historyRef = useRef<BornoProject[]>([]);
  const measureCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const lastTapRef = useRef<{ key: string; time: number } | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [copied, setCopied] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const dragRef = useRef<null | {
    mode: 'textY' | 'element' | 'resize';
    startX: number;
    startY: number;
    startTextY: number;
    elIndex: number;
    startElX: number;
    startElY: number;
    startSize: number;
    moved: boolean;
  }>(null);

  // প্রিভিউয়ের আসল পিক্সেল মাপ (স্ক্রিন ঘুরলে/রিসাইজ হলে নতুন করে মাপে)
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fontFamily = project.visual.fontFamily || 'Noto Sans Bengali';
  const captionEnabled = Boolean(project.visual.captionEnabled);

  const textBoxes = useMemo(() => {
    if (!scene) return {} as Partial<Record<TextKind, Box>>;
    if (!measureCtxRef.current) {
      measureCtxRef.current = document.createElement('canvas').getContext('2d');
    }
    const ctx = measureCtxRef.current;
    if (!ctx) return {} as Partial<Record<TextKind, Box>>;
    return computeTextBoxes(scene, fontFamily, captionEnabled, size.w, size.h, ctx);
  }, [
    scene?.onScreenText,
    scene?.title,
    scene?.arabicText,
    scene?.referenceText,
    scene?.textY,
    scene?.fontScale,
    fontFamily,
    captionEnabled,
    size.w,
    size.h,
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!scene) return null;

  const textY = typeof scene.textY === 'number' ? clamp(scene.textY, 0.05, 0.95) : 0.44;
  const m = Math.min(size.w, size.h);
  const elements = scene.elements || [];
  const selectedElement =
    selection?.kind === 'element' ? elements[selection.index] : undefined;

  const getText = (kind: TextKind): string => {
    if (kind === 'main') return scene.onScreenText || scene.title || '';
    if (kind === 'arabic') return scene.arabicText || '';
    return scene.referenceText || '';
  };

  const setText = (kind: TextKind, value: string) => {
    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
      ...s,
      ...(kind === 'main'
        ? { onScreenText: value }
        : kind === 'arabic'
          ? { arabicText: value }
          : { referenceText: value }),
    }));
    onChange(next);
  };

  const pushHistory = () => {
    const last = historyRef.current[historyRef.current.length - 1];
    if (last !== projectRef.current) {
      historyRef.current.push(projectRef.current);
      if (historyRef.current.length > 30) historyRef.current.shift();
    }
  };

  const handleUndo = () => {
    const prev = historyRef.current.pop();
    if (prev) {
      onChange(prev);
      onCommit(prev);
      setSelection(null);
    }
  };

  const handleCopyText = (value: string) => {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      })
      .catch(() => undefined);
  };

  const commitScene = (updater: (s: SceneItem) => SceneItem) => {
    pushHistory();
    const next = updateScene(projectRef.current, sceneIndex, updater);
    onChange(next);
    onCommit(next);
  };

  const updateElement = (index: number, patch: Partial<NonNullable<SceneItem['elements']>[number]>) => {
    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
      ...s,
      elements: (s.elements || []).map((el, i) => (i === index ? { ...el, ...patch } : el)),
    }));
    onChange(next);
  };

  const startDrag = (
    e: React.PointerEvent,
    mode: 'textY' | 'element' | 'resize',
    elIndex = -1,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const el = scene.elements?.[elIndex];
    pushHistory();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startTextY: textY,
      elIndex,
      startElX: typeof el?.x === 'number' ? el.x : 0.5,
      startElY: typeof el?.y === 'number' ? el.y : ELEMENT_DEFAULT_Y,
      startSize: typeof el?.size === 'number' ? el.size : ELEMENT_DEFAULT_SIZE,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const box = containerRef.current;
    if (!drag || !box) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return; // ছোট কাঁপুনি = ট্যাপ, টানা নয়
    drag.moved = true;
    const rect = box.getBoundingClientRect();
    if (drag.mode === 'textY') {
      onChange(
        updateScene(projectRef.current, sceneIndex, (s) => ({
          ...s,
          textY: clamp(drag.startTextY + dy / rect.height, 0.05, 0.95),
        })),
      );
    } else if (drag.mode === 'element') {
      updateElement(drag.elIndex, {
        x: clamp(drag.startElX + dx / rect.width, 0, 1),
        y: clamp(drag.startElY + dy / rect.height, 0, 1),
      });
    } else {
      updateElement(drag.elIndex, {
        size: clamp(drag.startSize + dx / Math.min(rect.width, rect.height), 0.05, 0.5),
      });
    }
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (drag.moved) {
      onCommit(projectRef.current);
    }
  };

  /** ট্যাপ = সিলেক্ট; একই বাক্সে ৩২০ms-এর মধ্যে দ্বিতীয় ট্যাপ = লেখার ঘরে ফোকাস। */
  const registerTap = (key: string, wasDrag: boolean) => {
    if (wasDrag) {
      lastTapRef.current = null;
      return;
    }
    const now = Date.now();
    const last = lastTapRef.current;
    if (last && last.key === key && now - last.time < 320) {
      lastTapRef.current = null;
      window.setTimeout(() => textInputRef.current?.focus(), 0);
    } else {
      lastTapRef.current = { key, time: now };
    }
  };

  const chipBase =
    'shrink-0 min-h-[32px] px-3 rounded-full border text-[11px] cursor-pointer whitespace-nowrap';

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-20 touch-none select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={() => setSelection(null)}
    >
      {/* লেখার বাক্স — শুধু আউটলাইন, ভেতরে কোনো লেখা আঁকা হয় না (ডাবল দেখানো বন্ধ) */}
      {(Object.keys(textBoxes) as TextKind[]).map((kind) => {
        const b = textBoxes[kind];
        if (!b) return null;
        const isSel = selection?.kind === kind;
        return (
          <div
            key={kind}
            role="button"
            tabIndex={0}
            aria-label={TEXT_LABEL[kind]}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              setSelection({ kind });
              startDrag(e, 'textY');
            }}
            onPointerUp={() => registerTap(kind, Boolean(dragRef.current?.moved))}
            className={`absolute rounded-md cursor-grab active:cursor-grabbing ${
              isSel
                ? 'border-2 border-[#E5B84B] bg-[#E5B84B]/10'
                : 'border border-dashed border-white/40 bg-transparent'
            }`}
            style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
          >
            {isSel && (
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded bg-[#E5B84B] px-1.5 text-[10px] font-semibold leading-4 text-[#04120C] whitespace-nowrap">
                {TEXT_LABEL[kind]}
              </span>
            )}
          </div>
        );
      })}

      {/* এলিমেন্ট বাক্স — রেন্ডারারের মতোই x,y,size (ভগ্নাংশ) ব্যবহার করে */}
      {elements.map((el, idx) => {
        const x = typeof el.x === 'number' ? el.x : 0.5;
        const y = typeof el.y === 'number' ? el.y : ELEMENT_DEFAULT_Y;
        const px = Math.max(24, (typeof el.size === 'number' ? el.size : ELEMENT_DEFAULT_SIZE) * m);
        const boxPx = Math.max(px, MIN_TOUCH);
        const isSel = selection?.kind === 'element' && selection.index === idx;
        return (
          <div
            key={`${el.type}-${idx}`}
            role="button"
            tabIndex={0}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              setSelection({ kind: 'element', index: idx });
              startDrag(e, 'element', idx);
            }}
            onPointerUp={() => registerTap(`el-${idx}`, Boolean(dragRef.current?.moved))}
            className={`absolute rounded-md cursor-grab active:cursor-grabbing ${
              isSel
                ? 'border-2 border-[#E5B84B] bg-[#E5B84B]/10'
                : 'border border-dashed border-white/40 bg-transparent'
            }`}
            style={{
              left: x * size.w - boxPx / 2,
              top: y * size.h - boxPx / 2,
              width: boxPx,
              height: boxPx,
            }}
          >
            {isSel && (
              <>
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 max-w-[160px] truncate rounded bg-[#E5B84B] px-1.5 text-[10px] font-semibold leading-4 text-[#04120C] whitespace-nowrap">
                  {el.text || el.label || el.type}
                </span>
                <span
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => startDrag(e, 'resize', idx)}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#E5B84B] border border-[#06140F] cursor-nwse-resize"
                  title="টেনে ছোট-বড় করুন"
                />
              </>
            )}
          </div>
        );
      })}

      {/* নিচের এডিট প্যানেল */}
      <div
        className="absolute bottom-2 inset-x-2 rounded-xl bg-[#06140F] border border-emerald-500/30 p-3 space-y-2 text-xs"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* যেকোনো লেখা/এলিমেন্ট সরাসরি বেছে নেওয়ার চিপ */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
          {(['main', 'arabic', 'reference'] as TextKind[])
            .filter((k) => k === 'main' || textBoxes[k])
            .map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSelection({ kind: k })}
                className={`${chipBase} ${
                  selection?.kind === k
                    ? 'bg-[#E5B84B] border-[#E5B84B] text-[#04120C] font-semibold'
                    : 'bg-[#102A21] border-emerald-500/25 text-[#ECFDF5]'
                }`}
              >
                {TEXT_LABEL[k]}
              </button>
            ))}
          {elements.map((el, i) => (
            <button
              key={`chip-${el.type}-${i}`}
              type="button"
              onClick={() => setSelection({ kind: 'element', index: i })}
              className={`${chipBase} max-w-[140px] truncate ${
                selection?.kind === 'element' && selection.index === i
                  ? 'bg-[#E5B84B] border-[#E5B84B] text-[#04120C] font-semibold'
                  : 'bg-[#102A21] border-emerald-500/25 text-[#ECFDF5]'
              }`}
            >
              {el.text || el.label || el.type}
            </button>
          ))}
        </div>

        {selection && selection.kind !== 'element' ? (
          <>
            <div className="flex items-center gap-2">
              <input
                ref={textInputRef}
                value={getText(selection.kind)}
                dir={selection.kind === 'arabic' ? 'rtl' : undefined}
                onChange={(e) => setText(selection.kind, e.target.value)}
                onBlur={() => onCommit(projectRef.current)}
                placeholder={TEXT_LABEL[selection.kind]}
                className="flex-1 min-w-0 min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-3 text-[#ECFDF5] outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopyText(getText(selection.kind))}
                aria-label="কপি"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center gap-1 px-2 rounded-lg bg-[#102A21] border border-emerald-500/25 text-[#ECFDF5] cursor-pointer shrink-0"
              >
                <Copy className="w-4 h-4" />
                {copied && <span>হয়েছে</span>}
              </button>
              <button
                type="button"
                onClick={() => {
                  const kind = selection.kind;
                  commitScene((s) => ({
                    ...s,
                    ...(kind === 'main'
                      ? { onScreenText: '' }
                      : kind === 'arabic'
                        ? { arabicText: '' }
                        : { referenceText: '' }),
                  }));
                  if (kind !== 'main') setSelection(null);
                }}
                aria-label="লেখা মুছুন"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-red-950/60 border border-red-500/30 text-red-300 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            {selection.kind === 'main' && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[#93B8AA]">
                  <span>সাইজ</span>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.05}
                    value={scene.fontScale ?? 1}
                    onChange={(e) =>
                      onChange(
                        updateScene(projectRef.current, sceneIndex, (s) => ({
                          ...s,
                          fontScale: Number(e.target.value),
                        })),
                      )
                    }
                    onPointerUp={() => onCommit(projectRef.current)}
                    className="accent-[#E5B84B] w-24"
                  />
                  <span className="text-[#ECFDF5] font-mono-tabular">
                    {Math.round((scene.fontScale ?? 1) * 100)}%
                  </span>
                </label>
                <label className="flex items-center gap-2 text-[#93B8AA]">
                  <span>সময় (সেকেন্ড)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={scene.durationSec}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(60, Number(e.target.value) || 1));
                      onChange(
                        updateScene(projectRef.current, sceneIndex, (s) => ({
                          ...s,
                          durationSec: v,
                        })),
                      );
                    }}
                    onBlur={() => onCommit(projectRef.current)}
                    className="w-16 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                  />
                </label>
              </div>
            )}
          </>
        ) : selection?.kind === 'element' && selectedElement ? (
          <>
            <div className="flex items-center gap-2">
              <input
                ref={textInputRef}
                value={selectedElement.text || selectedElement.label || ''}
                onChange={(e) => updateElement(selection.index, { text: e.target.value })}
                onBlur={() => onCommit(projectRef.current)}
                placeholder="এলিমেন্টের লেখা"
                className="flex-1 min-w-0 min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-3 text-[#ECFDF5] outline-none"
              />
              <label className="flex items-center gap-1.5 text-[#93B8AA] shrink-0">
                <span>রং</span>
                <input
                  type="color"
                  value={selectedElement.color || '#E5B84B'}
                  onChange={(e) => updateElement(selection.index, { color: e.target.value })}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-9 h-9 rounded-lg bg-transparent cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const idx = selection.index;
                  commitScene((s) => ({
                    ...s,
                    elements: (s.elements || []).filter((_, i) => i !== idx),
                  }));
                  setSelection(null);
                }}
                aria-label="এলিমেন্ট মুছুন"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-red-950/60 border border-red-500/30 text-red-300 cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-[#93B8AA]">
                <span>সাইজ</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.4}
                  step={0.01}
                  value={
                    typeof selectedElement.size === 'number' ? selectedElement.size : ELEMENT_DEFAULT_SIZE
                  }
                  onChange={(e) => updateElement(selection.index, { size: Number(e.target.value) })}
                  onPointerUp={() => onCommit(projectRef.current)}
                  className="accent-[#E5B84B] w-24"
                />
                <span className="text-[#ECFDF5] font-mono-tabular">
                  {Math.round(
                    (typeof selectedElement.size === 'number'
                      ? selectedElement.size
                      : ELEMENT_DEFAULT_SIZE) * 100,
                  )}
                  %
                </span>
              </label>
              <label className="flex items-center gap-2 text-[#93B8AA]">
                <span>শুরু</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={selectedElement.start ?? 0.2}
                  onChange={(e) => updateElement(selection.index, { start: Number(e.target.value) || 0 })}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-14 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                />
              </label>
              <label className="flex items-center gap-2 text-[#93B8AA]">
                <span>শেষ</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={selectedElement.end ?? scene.durationSec}
                  onChange={(e) => updateElement(selection.index, { end: Number(e.target.value) || 0 })}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-14 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                />
              </label>
            </div>
          </>
        ) : (
          <p className="text-[#93B8AA] leading-relaxed">
            লেখা বা এলিমেন্টে ট্যাপ করে একটি সিলেক্ট করুন। টেনে সরান, ডাবল ট্যাপে লেখা বদলান।
            ওপরের চিপ থেকেও আলাদা আলাদা বেছে নিতে পারবেন। প্লেব্যাক এখন থেমে আছে।
          </p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={historyRef.current.length === 0}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#102A21] border border-emerald-500/25 text-xs text-[#ECFDF5] cursor-pointer disabled:opacity-40"
          >
            <Undo2 className="w-3.5 h-3.5" />
            পূর্বাবস্থায়
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-emerald-500 text-[#04120C] font-semibold text-xs cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            সম্পন্ন
          </button>
          <span className="text-[11px] text-[#7FA697] ms-auto">
            দৃশ্য {sceneIndex + 1}/{project.scenes.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#93B8AA] hover:text-[#ECFDF5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
