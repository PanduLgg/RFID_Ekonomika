import React from 'react';

interface SchoolLogoProps {
  className?: string;
  variant?: 'full' | 'compact' | 'icon';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  customUrl?: string;
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  className = '',
  variant = 'full',
  size = 'md',
  customUrl
}) => {
  // Height map for responsive rendering
  const heightClasses = {
    xs: 'h-6 sm:h-7',
    sm: 'h-8 sm:h-9',
    md: 'h-10 sm:h-11',
    lg: 'h-14 sm:h-16',
    xl: 'h-20 sm:h-24',
  };

  const logoSrc = customUrl?.trim() || '/logo.png';

  return (
    <div className={`inline-flex items-center justify-center shrink-0 select-none max-h-full max-w-full overflow-hidden ${className}`}>
      <img
        src={logoSrc}
        alt="Logo Sekolah"
        referrerPolicy="no-referrer"
        className={`${heightClasses[size] || heightClasses.md} max-h-full max-w-full w-auto object-contain block`}
        onError={(e) => {
          // Fallback to default png/svg if custom fails
          const target = e.currentTarget;
          if (customUrl && target.src !== window.location.origin + '/logo.png' && target.src !== window.location.origin + '/logo.svg') {
            target.src = '/logo.png';
          } else if (!target.src.endsWith('/logo.svg')) {
            target.src = '/logo.svg';
          }
        }}
      />
    </div>
  );
};
