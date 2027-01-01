import React, { useState } from 'react';
import { Leaf } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackIcon?: React.ReactNode;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackIcon,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#EAF1FA] to-[#DCE8F6] text-[#123B70] ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallbackIcon ?? <Leaf className="w-7 h-7 text-[#18A66A]" strokeWidth={1.75} />}
        {fallbackLabel && (
          <span className="mt-1.5 text-xs font-medium text-[#172B4D]/75 px-3 text-center">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
