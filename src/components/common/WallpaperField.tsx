import React from 'react';
import { BrandMark } from './BrandMark';

export const WallpaperField: React.FC<{ presetId?: string }> = ({ presetId }) => {
  const preset = ['signal-flow', 'orbit'].includes(presetId || '') ? presetId : 'dot-grid';
  return (
    <div aria-hidden="true" data-wallpaper={preset} className={`studio-wallpaper studio-wallpaper--${preset}`}>
      <div className="studio-wallpaper__center-veil" />
      <BrandMark
        variant="outline"
        strokeWidth={1.15}
        vectorEffect="non-scaling-stroke"
        className="studio-wallpaper__logo"
      />
    </div>
  );
};
