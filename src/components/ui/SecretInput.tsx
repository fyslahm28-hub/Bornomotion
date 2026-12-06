import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface SecretInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  wrapperClassName?: string;
  showLabel?: string;
  hideLabel?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  onValueChange?: (value: string) => void;
}

export const SecretInput: React.FC<SecretInputProps> = ({
  label,
  wrapperClassName = '',
  className = '',
  showLabel = 'Show key',
  hideLabel = 'Hide key',
  inputRef,
  onValueChange,
  onChange,
  onInput,
  ...rest
}) => {
  const [revealed, setRevealed] = useState(false);

  return (
    <div className={`min-w-0 ${wrapperClassName}`}>
      {label && (
        <label className="block text-[11px] text-[#93B8AA] mb-1 truncate">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          {...rest}
          ref={inputRef}
          type={revealed ? 'text' : 'password'}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => {
            onChange?.(e);
            onValueChange?.(e.target.value);
          }}
          onInput={(e) => {
            onInput?.(e);
            const target = e.currentTarget;
            if (target && typeof target.value === 'string') {
              onValueChange?.(target.value);
            }
          }}
          className={`w-full min-h-[42px] rounded-xl bg-[#06140F] border border-emerald-500/20 focus:border-[#E5B84B] focus:outline-none ps-3 pe-11 text-xs text-[#ECFDF5] font-mono-tabular ${className}`}
        />
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          aria-label={revealed ? hideLabel : showLabel}
          title={revealed ? hideLabel : showLabel}
          className="absolute end-1 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#93B8AA] hover:text-[#ECFDF5] hover:bg-[#102A21] cursor-pointer"
        >
          {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
