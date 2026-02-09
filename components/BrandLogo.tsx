import React, { useState } from 'react';

interface BrandLogoProps {
  className?: string;
  imageClassName?: string;
  fallbackClassName?: string;
  alt?: string;
}

const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  imageClassName = '',
  fallbackClassName = '',
  alt = 'FLW',
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className={className}>
      {!imageFailed && (
        <img
          src="/logo.png"
          alt={alt}
          className={imageClassName}
          onError={() => setImageFailed(true)}
        />
      )}
      {imageFailed && <span className={fallbackClassName}>FLW</span>}
    </div>
  );
};

export default BrandLogo;
