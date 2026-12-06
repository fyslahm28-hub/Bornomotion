import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Cpu, Sparkles, X } from 'lucide-react';
import type { ProviderConfig } from '../../types/bornomotion';

interface ProviderSelectorProps {
  value: string;
  providers: ProviderConfig[];
  onChange: (providerId: string) => void;
  label?: string;
  includeAutoOption?: boolean;
  autoTitle?: string;
  autoSubtitle?: string;
  autoBadge?: string;
  disabledLabel?: string;
  configuredLabel?: string;
  setupNeededLabel?: string;
  activeLabel?: string;
  compact?: boolean;
  className?: string;
}

function getProviderMonogram(p: ProviderConfig): string {
  const words = p.name.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }
  return p.name.slice(0, 2).toUpperCase();
}

function isProviderConfigured(p: ProviderConfig): boolean {
  if (p.runtimeStatus) {
    return p.runtimeStatus.keySaved && p.runtimeStatus.keyDecryptable;
  }
  if (p.isServerManaged) {
    return (
      Boolean(p.serverKeyConfigured) ||
      p.keyPool.some((k) => k.enabled && k.status !== 'disabled')
    );
  }
  return p.keyPool.some((k) => k.enabled && k.status !== 'disabled');
}

function getProviderStatusMeta(
  p: ProviderConfig,
  labels: { active: string; configured: string; setup: string; disabled: string },
): { text: string; dotClass: string; textClass: string } {
  if (!p.enabled || p.runtimeStatus?.stage === 'DISABLED') {
    return {
      text: labels.disabled,
      dotClass: 'bg-[#63887A]',
      textClass: 'text-[#7FA697]',
    };
  }
  if (p.runtimeStatus) {
    if (!p.runtimeStatus.keySaved) {
      return {
        text: labels.setup,
        dotClass: 'bg-[#E5B84B]',
        textClass: 'text-[#FDE68A]',
      };
    }
    if (p.runtimeStatus.stage === 'CONNECTION_FAILED' || !p.runtimeStatus.keyDecryptable) {
      return {
        text: 'Connection Failed',
        dotClass: 'bg-red-400',
        textClass: 'text-red-300',
      };
    }
    if (p.runtimeStatus.agentReady) {
      return {
        text: 'Agent Ready',
        dotClass: 'bg-emerald-400',
        textClass: 'text-emerald-300',
      };
    }
    if (p.runtimeStatus.connectionVerified && !p.runtimeStatus.modelAvailable) {
      return {
        text: 'Verified (No Model)',
        dotClass: 'bg-[#E5B84B]',
        textClass: 'text-[#FDE68A]',
      };
    }
    return {
      text: 'Key Saved (Unverified)',
      dotClass: 'bg-[#E5B84B]',
      textClass: 'text-[#FDE68A]',
    };
  }
  if (!isProviderConfigured(p)) {
    return {
      text: labels.setup,
      dotClass: 'bg-[#E5B84B]',
      textClass: 'text-[#FDE68A]',
    };
  }
  if (p.health === 'error') {
    return {
      text: 'Connection Failed',
      dotClass: 'bg-red-400',
      textClass: 'text-red-300',
    };
  }
  if (p.health === 'degraded') {
    return {
      text: 'Rate Limited',
      dotClass: 'bg-[#E5B84B]',
      textClass: 'text-[#FDE68A]',
    };
  }
  if (p.health === 'healthy') {
    return {
      text: 'Agent Ready',
      dotClass: 'bg-emerald-400',
      textClass: 'text-emerald-300',
    };
  }
  return {
    text: 'Key Saved (Unverified)',
    dotClass: 'bg-[#E5B84B]',
    textClass: 'text-[#FDE68A]',
  };
}

export const ProviderSelector: React.FC<ProviderSelectorProps> = ({
  value,
  providers,
  onChange,
  label,
  includeAutoOption = false,
  autoTitle = 'AUTO — Smart Provider Routing',
  autoSubtitle,
  autoBadge = 'AUTO',
  disabledLabel = 'Disabled',
  configuredLabel = 'Ready',
  setupNeededLabel = 'Key Needed',
  activeLabel = 'Active',
  compact = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [isMobileSheet, setIsMobileSheet] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const sortedProviders = useMemo(
    () => providers.slice().sort((a, b) => a.priority - b.priority),
    [providers],
  );

  const autoBestProvider = useMemo(() => {
    const ready = sortedProviders.filter(
      (p) =>
        p.enabled &&
        (p.runtimeStatus ? p.runtimeStatus.agentReady : isProviderConfigured(p) && p.health === 'healthy'),
    );
    const configured = sortedProviders.filter((p) => p.enabled && isProviderConfigured(p));
    return (
      ready[0] ||
      configured[0] ||
      sortedProviders.find((p) => p.enabled) ||
      sortedProviders[0] ||
      null
    );
  }, [sortedProviders]);

  const isAuto = includeAutoOption && value === 'auto';
  const selectedProvider = isAuto
    ? null
    : sortedProviders.find((p) => p.id === value) || sortedProviders[0] || null;

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const mobile = window.innerWidth < 640;
      setIsMobileSheet(mobile);
      if (mobile || !triggerRef.current) return;

      const rect = triggerRef.current.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const width = Math.min(viewportW - 24, Math.max(rect.width, 320, 380));
      const spaceBelow = viewportH - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openUpward = spaceBelow < 250 && spaceAbove > spaceBelow;
      const left = Math.max(12, Math.min(rect.left, viewportW - width - 12));
      const maxHeight = Math.max(200, Math.min(380, openUpward ? spaceAbove : spaceBelow));

      setMenuStyle({
        position: 'fixed',
        left,
        width,
        maxHeight,
        ...(openUpward ? { bottom: viewportH - rect.top + 6 } : { top: rect.bottom + 6 }),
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
  }, [open]);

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
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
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

  const statusLabels = {
    active: activeLabel,
    configured: configuredLabel,
    setup: setupNeededLabel,
    disabled: disabledLabel,
  };

  const renderOptions = () => (
    <div
      id={listId}
      role="listbox"
      aria-label={label || 'AI Provider'}
      className="overflow-y-auto overscroll-contain p-1.5 space-y-1"
      style={{ maxHeight: isMobileSheet ? '64dvh' : undefined }}
    >
      {includeAutoOption && (
        <button
          type="button"
          role="option"
          aria-selected={isAuto}
          onClick={() => {
            onChange('auto');
            setOpen(false);
            triggerRef.current?.focus();
          }}
          className={`w-full min-h-[54px] px-3 py-2 rounded-xl text-start flex items-center gap-3 transition-colors cursor-pointer ${
            isAuto
              ? 'bg-[#102A21] border border-[#E5B84B]/50 text-[#ECFDF5]'
              : 'border border-emerald-500/10 hover:bg-[#102A21]/70 text-[#ECFDF5]'
          }`}
        >
          <div className="w-8 h-8 rounded-lg bg-[#E5B84B]/15 border border-[#E5B84B]/35 text-[#E5B84B] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate">
                {autoTitle}
              </span>
              <span className="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#E5B84B] text-[#06140F]">
                {autoBadge}
              </span>
            </div>
            <div className="text-[11px] text-[#93B8AA] truncate mt-0.5">
              {autoSubtitle ||
                (autoBestProvider
                  ? `${autoBestProvider.name} · ${autoBestProvider.modelId}`
                  : 'Selects best configured provider')}
            </div>
          </div>
          <span
            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
              isAuto
                ? 'border-[#E5B84B] bg-[#E5B84B] text-[#06140F]'
                : 'border-emerald-500/35'
            }`}
          >
            {isAuto && <Check className="w-3 h-3 stroke-[3]" />}
          </span>
        </button>
      )}

      {sortedProviders.map((p) => {
        const isSelected = !isAuto && selectedProvider?.id === p.id;
        const status = getProviderStatusMeta(p, statusLabels);
        return (
          <button
            key={p.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            onClick={() => {
              onChange(p.id);
              setOpen(false);
              triggerRef.current?.focus();
            }}
            className={`w-full min-h-[54px] px-3 py-2 rounded-xl text-start flex items-center gap-3 transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[#102A21] border border-[#E5B84B]/45 text-[#ECFDF5]'
                : 'border border-transparent hover:bg-[#102A21]/70 text-[#ECFDF5]'
            }`}
          >
            {/* Fixed 32x32 uniform icon container — never stretches or overlaps */}
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-bold font-mono-tabular border ${
                p.enabled
                  ? 'bg-[#06140F] border-emerald-500/30 text-emerald-300'
                  : 'bg-[#06140F]/60 border-emerald-500/10 text-[#63887A]'
              }`}
            >
              {getProviderMonogram(p)}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs sm:text-sm font-semibold text-[#ECFDF5] truncate">
                  {p.name}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[10px] font-medium shrink-0 ${status.textClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
                  <span>{status.text}</span>
                </span>
              </div>
              <div className="text-[11px] font-mono-tabular text-[#93B8AA] truncate mt-0.5">
                {p.modelId} · #{p.priority}
              </div>
            </div>

            <span
              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                isSelected
                  ? 'border-[#E5B84B] bg-[#E5B84B] text-[#06140F]'
                  : 'border-emerald-500/35'
              }`}
            >
              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
          </button>
        );
      })}
    </div>
  );

  const selectedMeta = selectedProvider
    ? getProviderStatusMeta(selectedProvider, statusLabels)
    : null;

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
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`w-full ${
          compact ? 'min-h-[40px] px-3 py-1.5' : 'min-h-[44px] px-3 py-2'
        } rounded-xl bg-[#06140F] hover:bg-[#081C15] border ${
          open ? 'border-[#E5B84B]' : 'border-emerald-500/20 hover:border-[#E5B84B]/40'
        } text-start flex items-center justify-between gap-2.5 transition-colors cursor-pointer`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-7 h-7 rounded-lg bg-[#102A21] border border-emerald-500/25 flex items-center justify-center shrink-0 text-[10px] font-bold font-mono-tabular text-[#E5B84B]">
            {isAuto ? (
              <Sparkles className="w-3.5 h-3.5" />
            ) : selectedProvider ? (
              getProviderMonogram(selectedProvider)
            ) : (
              <Cpu className="w-3.5 h-3.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {isAuto ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs sm:text-sm font-medium text-[#ECFDF5] truncate">
                  {autoTitle}
                </span>
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#E5B84B]/20 text-[#FDE68A] border border-[#E5B84B]/35">
                  {autoBadge}
                </span>
              </div>
            ) : selectedProvider ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs sm:text-sm font-medium text-[#ECFDF5] truncate">
                    {selectedProvider.name}
                  </span>
                  {selectedMeta && (
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selectedMeta.dotClass}`} />
                  )}
                </div>
                <div className="text-[11px] font-mono-tabular text-[#93B8AA] truncate">
                  {selectedProvider.modelId}
                </div>
              </>
            ) : (
              <span className="text-xs text-[#93B8AA]">Select AI Provider</span>
            )}
          </div>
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
              <div className="flex-1" onClick={() => setOpen(false)} aria-hidden="true" />
              <div
                ref={menuRef}
                className="w-full rounded-t-2xl bg-[#0B1F18] border-t border-emerald-500/25 shadow-2xl pb-safe overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-emerald-500/15 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#ECFDF5] truncate">
                    {label || 'AI Provider'}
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
                {renderOptions()}
              </div>
            </div>
          ) : (
            <div
              ref={menuRef}
              style={menuStyle}
              className="rounded-2xl bg-[#0B1F18] border border-emerald-500/30 shadow-2xl overflow-hidden flex flex-col"
            >
              {renderOptions()}
            </div>
          ),
          document.body,
        )}
    </div>
  );
};
