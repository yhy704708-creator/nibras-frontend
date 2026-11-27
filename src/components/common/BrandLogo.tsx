import React, { useState } from 'react';

export const OFFICIAL_LOGO_URL = 'https://iili.io/nlYPoj1.png';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  showSubtext?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = false,
  showSubtext = false,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  const dimensions = {
    sm: 'w-9 h-9 rounded-xl',
    md: 'w-11 h-11 rounded-2xl',
    lg: 'w-16 h-16 rounded-2xl',
    xl: 'w-20 h-20 rounded-3xl',
  }[size];

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div
        className={`${dimensions} relative flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs shrink-0 overflow-hidden p-1`}
      >
        {!imgError ? (
          <img
            src={OFFICIAL_LOGO_URL}
            alt="شعار منصة النبراس"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-contain"
          />
        ) : (
          <span className="font-bold text-teal-700 dark:text-teal-400 text-lg">ن</span>
        )}
      </div>

      {showText && (
        <div className="flex flex-col justify-center min-w-0">
          <span
            className={`font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate ${
              size === 'xl'
                ? 'text-2xl'
                : size === 'lg'
                ? 'text-xl'
                : 'text-lg'
            }`}
          >
            النبراس
          </span>
          {showSubtext && (
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              منصة مستر حمادة معتوق
            </span>
          )}
        </div>
      )}
    </div>
  );
};
