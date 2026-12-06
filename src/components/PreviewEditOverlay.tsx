import React, { useRef, useState } from 'react';
import { Check, Copy, Trash2, Undo2, X } from 'lucide-react';
import type { BornoProject, SceneItem } from '../types/bornomotion';

interface PreviewEditOverlayProps {
  project: BornoProject;
  sceneIndex: number;
  /** Live preview update (setProject only). */
  onChange: (next: BornoProject) => void;
  /** Persist to server (on drag end / input blur). */
  onCommit: (next: BornoProject) => void;
  onClose: () => void;
}

type Selection = { kind: 'main' } | { kind: 'element'; index: number } | null;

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

/**
 * Fix 6: প্রিভিউ এডিট মোড — Play-এর পাশের ✎ বোতামে চালু হয়, প্লেব্যাক থামে।
 * মূল লেখা ও এলিমেন্টে ট্যাপ = সিলেক্ট, টেনে নাড়ানো = সরানো, ডাবল ট্যাপ = লেখা
 * বদলানো; নিচের প্যানেলে লেখা/রং/সাইজ/শুরু-শেষ বদলানো যায়। সব পরিবর্তন
 * প্রজেক্ট JSON-এ (textY/fontScale/x/y) লেখা হয়, তাই প্রিভিউ, রেন্ডার ও
 * MP4 এক্সপোর্ট — সব জায়গায় থাকে।
 */
export const PreviewEditOverlay: React.FC<PreviewEditOverlayProps> = ({
  project,
  sceneIndex,
  onChange,
  onCommit,
  onClose,
}) => {
  const scene = project.scenes[sceneIndex];
  const containerRef = useRef<HTMLDivElement>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const historyRef = useRef<BornoProject[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [editingText, setEditingText] = useState(false);
  const [copied, setCopied] = useState(false);
  const dragRef = useRef<null | {
    mode: 'textY' | 'element' | 'resize';
    startX: number;
    startY: number;
    startTextY: number;
    elIndex: number;
    startElX: number;
    startElY: number;
    startSize: number;
  }>(null);

  if (!scene) return null;

  const textY = typeof scene.textY === 'number' ? clamp(scene.textY, 0.05, 0.95) : 0.44;
  const mainText = scene.onScreenText || scene.title;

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
      setEditingText(false);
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

  const startDrag = (
    e: React.PointerEvent,
    mode: 'textY' | 'element' | 'resize',
    elIndex = -1,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const el = scene.elements?.[elIndex];
    pushHistory();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      startTextY: textY,
      elIndex,
      startElX: typeof el?.x === 'number' ? el.x : 0.5,
      startElY: typeof el?.y === 'number' ? el.y : 0.5,
      startSize: typeof el?.size === 'number' ? el.size : 1,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const box = containerRef.current;
    if (!drag || !box) return;
    const rect = box.getBoundingClientRect();
    if (drag.mode === 'textY') {
      const next = updateScene(projectRef.current, sceneIndex, (s) => ({
        ...s,
        textY: clamp(drag.startTextY + (e.clientY - drag.startY) / rect.height, 0.05, 0.95),
      }));
      onChange(next);
    } else if (drag.mode === 'element') {
      const next = updateScene(projectRef.current, sceneIndex, (s) => ({
        ...s,
        elements: (s.elements || []).map((el, i) =>
          i === drag.elIndex
            ? {
                ...el,
                x: clamp(drag.startElX + (e.clientX - drag.startX) / rect.width, 0, 1),
                y: clamp(drag.startElY + (e.clientY - drag.startY) / rect.height, 0, 1),
              }
            : el,
        ),
      }));
      onChange(next);
    } else {
      const next = updateScene(projectRef.current, sceneIndex, (s) => ({
        ...s,
        elements: (s.elements || []).map((el, i) =>
          i === drag.elIndex
            ? { ...el, size: clamp(drag.startSize + (e.clientX - drag.startX) / rect.width, 0.3, 3) }
            : el,
        ),
      }));
      onChange(next);
    }
  };

  const handlePointerUp = () => {
    if (dragRef.current) {
      dragRef.current = null;
      onCommit(projectRef.current);
    }
  };

  const commitScene = (updater: (s: SceneItem) => SceneItem) => {
    pushHistory();
    const next = updateScene(projectRef.current, sceneIndex, updater);
    onChange(next);
    onCommit(next);
  };

  const selectedElement =
    selection?.kind === 'element' ? scene.elements?.[selection.index] : undefined;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 z-20 touch-none select-none"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={() => {
        if (!dragRef.current) setSelection(null);
      }}
    >
      {/* মূল লেখার বাক্স */}
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          setSelection({ kind: 'main' });
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setSelection({ kind: 'main' });
          setEditingText(true);
        }}
        onPointerDown={(e) => startDrag(e, 'textY')}
        onKeyDown={(e) => {
          if (e.key === 'Enter') setSelection({ kind: 'main' });
        }}
        className={`absolute left-[8%] right-[8%] -translate-y-1/2 rounded-lg border-2 px-2 py-1.5 text-center cursor-grab active:cursor-grabbing ${
          selection?.kind === 'main'
            ? 'border-[#E5B84B] bg-[#E5B84B]/15'
            : 'border-dashed border-white/50 bg-black/25'
        }`}
        style={{ top: `${textY * 100}%` }}
      >
        {editingText && selection?.kind === 'main' ? (
          <input
            autoFocus
            value={mainText}
            onChange={(e) => {
              const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                ...s,
                onScreenText: e.target.value,
              }));
              onChange(next);
            }}
            onBlur={() => {
              setEditingText(false);
              onCommit(projectRef.current);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setEditingText(false);
                onCommit(projectRef.current);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="w-full bg-[#06140F] border border-[#E5B84B] rounded px-2 py-1 text-sm text-[#ECFDF5] text-center outline-none"
          />
        ) : (
          <span className="text-sm font-bold text-white drop-shadow line-clamp-2">{mainText}</span>
        )}
        <span className="block text-[10px] text-white/70 mt-0.5">মূল লেখা — টেনে সরান · ডাবল ট্যাপে বদলান</span>
      </div>

      {/* এলিমেন্ট বাক্সগুলো */}
      {(scene.elements || []).map((el, idx) => {
        const x = typeof el.x === 'number' ? el.x : 0.5;
        const y = typeof el.y === 'number' ? el.y : 0.25 + idx * 0.09;
        const isSelected = selection?.kind === 'element' && selection.index === idx;
        return (
          <div
            key={`${el.type}-${idx}`}
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              setSelection({ kind: 'element', index: idx });
            }}
            onPointerDown={(e) => {
              setSelection({ kind: 'element', index: idx });
              startDrag(e, 'element', idx);
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-grab active:cursor-grabbing whitespace-nowrap ${
              isSelected
                ? 'border-[#E5B84B] bg-[#E5B84B]/25 text-white'
                : 'border-white/50 bg-black/40 text-white/90'
            }`}
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            {el.text || el.label || el.type}
            {isSelected && (
              <span
                role="button"
                tabIndex={0}
                onPointerDown={(e) => startDrag(e, 'resize', idx)}
                onClick={(e) => e.stopPropagation()}
                className="absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-[#E5B84B] border border-[#06140F] cursor-nwse-resize"
                title="টেনে ছোট-বড় করুন"
              />
            )}
          </div>
        );
      })}

      {/* নিচের এডিট প্যানেল */}
      <div
        className="absolute bottom-2 inset-x-2 rounded-xl bg-[#06140F]/95 border border-emerald-500/30 p-3 space-y-2 text-xs"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {selection?.kind === 'main' ? (
          <>
            <div className="flex items-center gap-2">
              <input
                value={mainText}
                onChange={(e) => {
                  const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                    ...s,
                    onScreenText: e.target.value,
                  }));
                  onChange(next);
                }}
                onBlur={() => onCommit(projectRef.current)}
                placeholder="মূল লেখা"
                className="flex-1 min-w-0 min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-3 text-[#ECFDF5] outline-none"
              />
              <button
                type="button"
                onClick={() => handleCopyText(mainText)}
                className="min-h-[38px] px-3 rounded-lg bg-[#102A21] border border-emerald-500/25 text-[#ECFDF5] cursor-pointer shrink-0"
              >
                {copied ? 'কপি হয়েছে' : 'কপি'}
              </button>
              <button
                type="button"
                onClick={() =>
                  commitScene((s) => ({ ...s, onScreenText: '' }))
                }
                aria-label="লেখা মুছুন"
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
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={scene.fontScale ?? 1}
                  onChange={(e) => {
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      fontScale: Number(e.target.value),
                    }));
                    onChange(next);
                  }}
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
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      durationSec: v,
                    }));
                    onChange(next);
                  }}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-16 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                />
              </label>
            </div>
          </>
        ) : selection?.kind === 'element' && selectedElement ? (
          <>
            <div className="flex items-center gap-2">
              <input
                value={selectedElement.text || selectedElement.label || ''}
                onChange={(e) => {
                  const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                    ...s,
                    elements: (s.elements || []).map((el, i) =>
                      i === selection.index ? { ...el, text: e.target.value } : el,
                    ),
                  }));
                  onChange(next);
                }}
                onBlur={() => onCommit(projectRef.current)}
                placeholder="এলিমেন্টের লেখা"
                className="flex-1 min-w-0 min-h-[38px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-3 text-[#ECFDF5] outline-none"
              />
              <label className="flex items-center gap-1.5 text-[#93B8AA] shrink-0">
                <span>রং</span>
                <input
                  type="color"
                  value={selectedElement.color || '#E5B84B'}
                  onChange={(e) => {
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      elements: (s.elements || []).map((el, i) =>
                        i === selection.index ? { ...el, color: e.target.value } : el,
                      ),
                    }));
                    onChange(next);
                  }}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-9 h-9 rounded-lg bg-transparent cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  commitScene((s) => ({
                    ...s,
                    elements: (s.elements || []).filter((_, i) => i !== selection.index),
                  }))
                }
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
                  min={0.3}
                  max={3}
                  step={0.1}
                  value={typeof selectedElement.size === 'number' ? selectedElement.size : 1}
                  onChange={(e) => {
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      elements: (s.elements || []).map((el, i) =>
                        i === selection.index ? { ...el, size: Number(e.target.value) } : el,
                      ),
                    }));
                    onChange(next);
                  }}
                  onPointerUp={() => onCommit(projectRef.current)}
                  className="accent-[#E5B84B] w-24"
                />
              </label>
              <label className="flex items-center gap-2 text-[#93B8AA]">
                <span>শুরু</span>
                <input
                  type="number"
                  min={0}
                  value={selectedElement.start ?? 0}
                  onChange={(e) => {
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      elements: (s.elements || []).map((el, i) =>
                        i === selection.index ? { ...el, start: Number(e.target.value) || 0 } : el,
                      ),
                    }));
                    onChange(next);
                  }}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-14 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                />
              </label>
              <label className="flex items-center gap-2 text-[#93B8AA]">
                <span>শেষ</span>
                <input
                  type="number"
                  min={0}
                  value={selectedElement.end ?? scene.durationSec}
                  onChange={(e) => {
                    const next = updateScene(projectRef.current, sceneIndex, (s) => ({
                      ...s,
                      elements: (s.elements || []).map((el, i) =>
                        i === selection.index ? { ...el, end: Number(e.target.value) || 0 } : el,
                      ),
                    }));
                    onChange(next);
                  }}
                  onBlur={() => onCommit(projectRef.current)}
                  className="w-14 min-h-[34px] rounded-lg bg-[#0B1F18] border border-emerald-500/25 px-2 text-[#ECFDF5] outline-none"
                />
              </label>
            </div>
          </>
        ) : (
          <p className="text-[#93B8AA] leading-relaxed">
            এডিট মোড চালু আছে — লেখা বা এলিমেন্টে ট্যাপ করে সিলেক্ট করুন, টেনে সরান, ডাবল
            ট্যাপে লেখা বদলান। প্লেব্যাক এখন থেমে আছে।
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
