import React from 'react';

// Optimized 256px WebP (13 KB) instead of the original 1254px PNG (1.5 MB).
// Strict Logo Placement Rules:
// 1. Always square aspect ratio (`aspect-square shrink-0`), never stretched or cropped oddly.
// 2. Fixed locked dimensions per context (`xs` | `sm` | `md` | `lg`) so images never inflate row/dropdown heights.
// 3. Only used for official BornoMotion app branding (Header, Splash, Auth/License, Owner Modal) — never inside provider lists or generic dropdown options.
export const OFFICIAL_LOGO_SRC = '/assets/bornomotion-logo-256.webp';

interface BrandLogoProps {
  tagline?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  layout?: 'horizontal' | 'stacked';
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BrandLogoProps['size']>, { box: string; title: string }> = {
  xs: {
    box: 'w-7 h-7 rounded-lg',
    title: 'text-xs tracking-[0.08em]',
  },
  sm: {
    box: 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl',
    title: 'text-xs sm:text-[15px] tracking-[0.09em] sm:tracking-[0.11em]',
  },
  md: {
    box: 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl',
    title: 'text-base sm:text-xl tracking-[0.11em] sm:tracking-[0.12em]',
  },
  lg: {
    box: 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl',
    title: 'text-lg sm:text-2xl tracking-[0.12em] sm:tracking-[0.14em]',
  },
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  tagline,
  size = 'sm',
  layout = 'horizontal',
  showTagline = false,
  className = '',
}) => {
  const tokens = SIZE_MAP[size];

  if (layout === 'stacked') {
    return (
      <div className={`flex flex-col items-center text-center select-none ${className}`}>
        <div
          className={`${tokens.box} aspect-square overflow-hidden border border-[#E5B84B]/45 bg-[#06140F] flex items-center justify-center shrink-0`}
        >
          <img
            src={OFFICIAL_LOGO_SRC}
            alt="BornoMotion Official Logo"
            width={80}
            height={80}
            className="w-full h-full object-contain block"
            decoding="async"
          />
        </div>
        <div className={`mt-2.5 font-bold uppercase text-[#ECFDF5] leading-none ${tokens.title}`}>
          BORNO <span className="text-[#E5B84B]">MOTION</span>
        </div>
        {showTagline && tagline && (
          <p className="mt-1.5 text-xs text-[#93B8AA] max-w-xs leading-relaxed">
            {tagline}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 sm:gap-3 min-w-0 select-none ${className}`}>
      <div
        className={`${tokens.box} aspect-square overflow-hidden border border-[#E5B84B]/40 bg-[#06140F] flex items-center justify-center shrink-0`}
      >
        <img
          src={OFFICIAL_LOGO_SRC}
          alt="BornoMotion Official Logo"
          width={40}
          height={40}
          className="w-full h-full object-contain block"
          decoding="async"
        />
      </div>
      <div className="min-w-0 flex flex-col items-start text-start">
        <span
          className={`font-bold uppercase text-[#ECFDF5] leading-none whitespace-nowrap ${tokens.title}`}
        >
          BORNO <span className="text-[#E5B84B]">MOTION</span>
        </span>
        {showTagline && tagline && (
          <span className="hidden lg:block mt-1 text-[11px] font-medium text-[#93B8AA] leading-none truncate max-w-[260px]">
            {tagline}
          </span>
        )}
      </div>
    </div>
  );
};
