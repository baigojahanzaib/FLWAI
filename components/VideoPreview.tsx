import React, { useEffect, useState } from 'react';
import { extractVideoPreviewFrame } from '../services/geminiService';

interface VideoPreviewProps {
  src: string;
  className?: string;
  controls?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  poster?: string;
  preload?: 'none' | 'metadata' | 'auto';
  preferPosterImage?: boolean;
  dataNodeMedia?: boolean;
}

const VideoPreview: React.FC<VideoPreviewProps> = ({
  src,
  className,
  controls = false,
  autoPlay = false,
  loop = false,
  muted = true,
  poster,
  preload = 'metadata',
  preferPosterImage = false,
  dataNodeMedia = false,
}) => {
  const [derivedPoster, setDerivedPoster] = useState<string | undefined>(poster);

  useEffect(() => {
    let cancelled = false;

    if (poster) {
      setDerivedPoster(poster);
      return () => {
        cancelled = true;
      };
    }

    setDerivedPoster(undefined);
    void extractVideoPreviewFrame(src).then((preview) => {
      if (!cancelled && preview) {
        setDerivedPoster(preview);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src, poster]);

  if (preferPosterImage && derivedPoster) {
    return <img src={derivedPoster} className={className} alt="Video preview" />;
  }

  return (
    <video
      src={src}
      poster={derivedPoster}
      data-node-media={dataNodeMedia ? 'true' : undefined}
      className={className}
      controls={controls}
      autoPlay={autoPlay}
      loop={loop}
      muted={muted}
      playsInline
      preload={preload}
    />
  );
};

export default VideoPreview;
