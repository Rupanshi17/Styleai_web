import { useEffect, useState } from 'react';
import { Shirt } from 'lucide-react';
import { getCachedImage } from '../utils/image.ts';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: SafeImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setResolvedSrc(src);
    setFailed(false);
  }, [src]);

  async function handleError() {
    if (resolvedSrc.startsWith('/api/uploads/')) {
      const cached = await getCachedImage(resolvedSrc);
      if (cached) {
        setResolvedSrc(cached);
        return;
      }
    }
    setFailed(true);
  }

  if (failed || !resolvedSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EAE8E0] dark:bg-[#1E221B] text-[#556349] dark:text-[#A8B0A0] p-4 text-center ${className}`}
      >
        <Shirt className="w-6 h-6 opacity-60" strokeWidth={1.5} />
        <span className="mt-2 text-xs font-medium line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
}
