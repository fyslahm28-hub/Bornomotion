import React from 'react';

// Optimized 256px WebP (13 KB) instead of the original 1254px PNG (1.5 MB):
// the logo renders at most 80px wide, so the big file only slowed loading.
export const OFFICIAL_LOGO_SRC = '/assets/bornomotion-logo-256.webp';

interface BrandLogoProps {
  tagline?: string;
  size?: 'sm' | 'md' | 'lg';
  layout?: 'horizontal' | 'stacked';
  showTagline?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  tagline,
  size = 'sm',
  layout = 'horizontal',
  showTagline = false,
  className = '',
}) => {
  const imageSizeClass =
    size === 'lg'
      ? 'w-16 h-16 sm:w-20 sm:h-20 rounded-2xl'
      : size === 'md'
        ? 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl'
        : 'w-8 h-8 sm:w-10 sm:h-10 rounded-xl';

  const titleClass =
    size === 'lg'
      ? 'text-lg sm:text-2xl tracking-[0.12em] sm:tracking-[0.14em]'
      : size === 'md'
        ? 'text-base sm:text-xl tracking-[0.11em] sm:tracking-[0.12em]'
        : 'text-xs sm:text-base tracking-[0.09em] sm:tracking-[0.11em]';

  if (layout === 'stacked') {
    return (
      <div className={`flex flex-col items-center text-center ${className}`}>
        <div
          className={`${imageSizeClass} overflow-hidden border border-[#E5B84B]/45 bg-[#06140F] shrink-0`}
        >
          <img
            src={OFFICIAL_LOGO_SRC}
            alt="BornoMotion Official Logo"
            className="w-full h-full object-cover"
            decoding="async"
          />
        </div>
        <div className={`mt-2.5 font-bold uppercase text-[#ECFDF5] ${titleClass}`}>
          BORNO <span className="text-[#E5B84B]">MOTION</span>
        </div>
        {showTagline && tagline && (
          <p className="mt-1 text-xs text-[#93B8AA] max-w-xs leading-relaxed">
            {tagline}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 sm:gap-3 min-w-0 ${className}`}>
      <div
        className={`${imageSizeClass} overflow-hidden border border-[#E5B84B]/40 bg-[#06140F] shrink-0`}
      >
        <img
          src={OFFICIAL_LOGO_SRC}
          alt="BornoMotion Official Logo"
          className="w-full h-full object-cover"
          decoding="async"
        />
      </div>
      <div className="min-w-0 flex flex-col items-start text-start">
        <span
          className={`font-bold uppercase text-[#ECFDF5] leading-none whitespace-nowrap ${titleClass}`}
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
