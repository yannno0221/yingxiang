import React from 'react';

export const WallpaperField: React.FC<{ presetId?: string }> = ({ presetId }) => {
  const preset = ['signal-flow', 'orbit'].includes(presetId || '') ? presetId : 'dot-grid';
  return <div aria-hidden="true" data-wallpaper={preset} className={`studio-wallpaper studio-wallpaper--${preset}`} />;
};
