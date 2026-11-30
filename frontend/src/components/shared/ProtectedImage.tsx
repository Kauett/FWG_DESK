import * as React from 'react';
import { ImageOff } from 'lucide-react';
import api from '@/lib/axios';
import { cn } from '@/lib/utils';

interface ProtectedImageProps {
  src: string;
  alt: string;
  className?: string;
}

/**
 * Loads a private media URL (/api/v1/media/...) using the authenticated Axios
 * client so JWT Authorization headers are sent without leaking tokens in URLs.
 */
export function ProtectedImage({ src, alt, className }: ProtectedImageProps) {
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [hasError, setHasError] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setHasError(false);
    setBlobUrl(null);

    if (!src) {
      setHasError(true);
      return;
    }

    api
      .get<Blob>(src, { responseType: 'blob' })
      .then((response) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(response.data);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setHasError(true);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  if (hasError) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-muted/40 text-muted-foreground',
          className,
        )}
      >
        <ImageOff className="h-6 w-6" />
      </div>
    );
  }

  if (!blobUrl) {
    return <div className={cn('animate-pulse bg-muted/50', className)} />;
  }

  return <img src={blobUrl} alt={alt} className={className} />;
}
