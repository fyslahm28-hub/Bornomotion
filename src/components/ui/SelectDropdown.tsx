import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

export interface SelectOptionItem<T extends string = string> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeTone?: 'auto' | 'emerald' | 'gold' | 'muted' | 'danger';
  disabled?: boolean;
  leading?: React.ReactNode;
}

interface SelectDropdownProps<T extends string = string> {
  value: T;
  options: SelectOptionItem<T>[];
  onChange: (value: T) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  align?: 'start' | 'end';
  ariaLabel?: string;
  leadingIcon?: React.ReactNode;
  triggerBadge?: string;
  triggerBadgeTone?: 'auto' | 'emerald' | 'gold' | 'muted';
  className?: string;
  menuTitle?: string;
}

const BADGE_CLASS: Record<NonNullable<SelectOptionItem['badgeTone']>, string> = {
  auto: 'bg-[#E5B84B]/18 text-[#FDE68A] border border-[#E5B84B]/40',
  emerald: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  gold: 'bg-[#E5B84B]/15 text-[#E5B84B] border border-[#E5B84B]/30',
  muted: 'bg-[#102A21] text-[#93B8AA] border border-emerald-500/15',
  danger: 'bg-red-950/60 text-red-300 border border-red-500/30',
};

export function SelectDropdown<T extends string = string>({
  value,
  options,
  onChange,
  label,
  placeholder = 'Select...',
  disabled = false,
  compact = false,
  align = 'start',
  ariaLabel,
  leadingIcon,
  triggerBadge,
  triggerBadgeTone = 'muted',
  className = '',
  menuTitle,
}: SelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [isMobileSheet, setIsMobileSheet] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  );

  // Determine mobile bottom sheet vs desktop anchored popover and clamp within viewport
  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const mobile = window.innerWidth < 640;
      setIsMobileSheet(mobile);
      if (mobile || !triggerRef.current) return;

      const rect = triggerRef.current.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const minW = Math.max(rect.width, compact ? 220 : 250);
      const maxW = Math.min(viewportW - 24, Math.max(minW, 340));
      const estimatedMenuH = Math.min(320, options.length * 50 + 24);
      const spaceBelow = viewportH - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUpward = spaceBelow < Math.min(estimatedMenuH, 210) && spaceAbove > spaceBelow;

      let left = align === 'end' ? rect.right - maxW : rect.left;
      left = Math.max(12, Math.min(left, viewportW - maxW - 12));

      const maxHeight = Math.max(160, Math.min(340, openUpward ? spaceAbove : spaceBelow));

      setMenuStyle({
        position: 'fixed',
        left,
        width: maxW,
        maxHeight,
        ...(openUpward
          ? { bottom: viewportH - rect.top + 6 }
          : { top: rect.bottom + 6 }),
        zIndex: 80,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, options.length, align, compact]);

  // Body scroll lock on mobile sheet + Escape / outside click handling
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth < 640) {
      document.body.style.overflow = 'hidden';
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const handleSelect = (opt: SelectOptionItem<T>) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const menuContent = (
    <div
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel || label || menuTitle || 'Options'}
      className="overflow-y-auto overscroll-contain p-1.5 space-y-1"
      style={{ maxHeight: isMobileSheet ? '62dvh' : undefined }}
    >
      {options.map((opt) => {
        const isSelected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="option"
            aria-selected={isSelected}
            disabled={opt.disabled}
            onClick={() => handleSelect(opt)}
            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-start flex items-center justify-between gap-2.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isSelected
                ? 'bg-[#102A21] border border-[#E5B84B]/45 text-[#ECFDF5]'
                : 'border border-transparent hover:bg-[#102A21]/70 text-[#ECFDF5]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {opt.leading && <div className="shrink-0">{opt.leading}</div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-medium truncate">
                    {opt.label}
                  </span>
                  {opt.badge && (
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${
                        BADGE_CLASS[opt.badgeTone || 'muted']
                      }`}
                    >
                      {opt.badge}
                    </span>
                  )}
                </div>
                {opt.sublabel && (
                  <div className="text-[11px] text-[#93B8AA] truncate mt-0.5">
                    {opt.sublabel}
                  </div>
                )}
              </div>
            </div>

            <span
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                isSelected
                  ? 'border-[#E5B84B] bg-[#E5B84B] text-[#06140F]'
                  : 'border-emerald-500/35 bg-transparent'
              }`}
            >
              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={`min-w-0 ${className}`}>
      {label && (
        <label className="block text-xs text-[#93B8AA] mb-1.5 truncate">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel || label}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`w-full ${
          compact ? 'min-h-[38px] px-2.5 py-1.5' : 'min-h-[44px] px-3 py-2'
        } rounded-xl bg-[#06140F] hover:bg-[#081C15] border ${
          open ? 'border-[#E5B84B]' : 'border-emerald-500/20 hover:border-[#E5B84B]/40'
        } text-start flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {leadingIcon && <span className="shrink-0 flex items-center">{leadingIcon}</span>}
          {selectedOption?.leading && !leadingIcon && (
            <span className="shrink-0 flex items-center">{selectedOption.leading}</span>
          )}
          <span className="text-xs sm:text-sm font-medium text-[#ECFDF5] truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {triggerBadge && (
            <span
              className={`shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${
                BADGE_CLASS[triggerBadgeTone]
              }`}
            >
              {triggerBadge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#93B8AA] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#E5B84B]' : ''
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          isMobileSheet ? (
            <div className="fixed inset-0 z-[80] flex flex-col justify-end bg-black/70 backdrop-blur-xs">
              <div
                className="flex-1"
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
              <div
                ref={menuRef}
                className="w-full rounded-t-2xl bg-[#0B1F18] border-t border-emerald-500/25 shadow-2xl pb-safe overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-emerald-500/15 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#ECFDF5] truncate">
                    {menuTitle || label || ariaLabel || placeholder}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                    className="min-w-[44px] min-h-[44px] -me-2 flex items-center justify-center rounded-xl text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {menuContent}
              </div>
            </div>
          ) : (
            <div
              ref={menuRef}
              style={menuStyle}
              className="rounded-2xl bg-[#0B1F18] border border-emerald-500/30 shadow-2xl overflow-hidden flex flex-col"
            >
              {menuContent}
            </div>
          ),
          document.body,
        )}
    </div>
  );
}
