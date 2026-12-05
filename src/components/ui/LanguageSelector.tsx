import React, { useMemo } from 'react';
import { Globe } from 'lucide-react';
import type { UILanguage } from '../../types/bornomotion';
import { LANGUAGE_OPTIONS } from '../../i18n/translations';
import { SelectDropdown, type SelectOptionItem } from './SelectDropdown';

interface LanguageSelectorProps {
  value: UILanguage;
  onChange: (lang: UILanguage) => void;
  label?: string;
  compact?: boolean;
  align?: 'start' | 'end';
  ariaLabel?: string;
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  label,
  compact = false,
  align = 'end',
  ariaLabel,
  className = '',
}) => {
  const options: SelectOptionItem<UILanguage>[] = useMemo(
    () =>
      LANGUAGE_OPTIONS.map((opt) => ({
        value: opt.code,
        label: opt.nativeName,
        sublabel: opt.englishName,
        badge: opt.dir === 'rtl' ? 'RTL' : opt.code.toUpperCase(),
        badgeTone: opt.dir === 'rtl' ? 'gold' : 'muted',
      })),
    [],
  );

  return (
    <SelectDropdown<UILanguage>
      value={value}
      options={options}
      onChange={onChange}
      label={label}
      compact={compact}
      align={align}
      ariaLabel={ariaLabel || label || 'Language'}
      menuTitle={label || ariaLabel || 'Language'}
      leadingIcon={<Globe className="w-3.5 h-3.5 text-[#E5B84B]" />}
      className={className}
    />
  );
};
