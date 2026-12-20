import React, { ImgHTMLAttributes, useEffect, useRef, useState } from 'react';
import { WebImageAssetService, WebImageRendition, isWebImageAssetRef } from '../../services/webImageAssets';

export interface CanvasImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  rendition?: WebImageRendition;
}

export const CanvasImage = React.forwardRef<HTMLImageElement, CanvasImageProps>(({ src, rendition = 'preview', loading = 'lazy', ...props }, forwardedRef) => {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [nearViewportSource, setNearViewportSource] = useState<string | null>(loading !== 'lazy' ? (src || null) : null);
  const [resolvedSrc, setResolvedSrc] = useState<string | undefined>();
  const isAsset = isWebImageAssetRef(src);
  const isManagedImage = Boolean(src) && (isAsset || src?.startsWith('data:image/') || src?.startsWith('/outputs/') || /^https?:\/\//i.test(src || ''));

  const isNearViewport = !isManagedImage || loading !== 'lazy' || nearViewportSource === src;

  useEffect(() => {
    if (!isManagedImage || loading !== 'lazy') {
      setNearViewportSource(src || null);
      return;
    }
    const element = imageRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setNearViewportSource(src || null);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNearViewportSource(src || null);
        observer.disconnect();
      }
    }, { rootMargin: '240px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isManagedImage, loading, src]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setResolvedSrc(undefined);
    if (!isManagedImage || !isNearViewport || !src) return () => { cancelled = true; };
    const assetRefPromise = isAsset ? Promise.resolve(src) : WebImageAssetService.store(src);
    void assetRefPromise.then((assetRef) => WebImageAssetService.createObjectUrl(assetRef, rendition)).then((url) => {
      if (!url) throw new Error('图片资产不存在');
      if (cancelled && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
      else {
        objectUrl = url;
        setResolvedSrc(url);
      }
    }).catch((error) => {
      console.warn('Could not load stored image asset:', error);
      // Only explicit original-rendition views may fall back to the source URL.
      // Normal canvas and gallery thumbnails must never decode a full-size source on storage failure.
      if (!cancelled && !isAsset && rendition === 'original') setResolvedSrc(src);
    });
    return () => {
      cancelled = true;
      if (objectUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(objectUrl);
    };
  }, [isAsset, isManagedImage, isNearViewport, rendition, src]);

  const finalSrc = isManagedImage ? resolvedSrc : src;
  const assignRef = (element: HTMLImageElement | null) => {
    imageRef.current = element;
    if (typeof forwardedRef === 'function') forwardedRef(element);
    else if (forwardedRef) (forwardedRef as any).current = element;
  };
  const crossOrigin = !props.crossOrigin && rendition === 'original' && /^https?:\/\//i.test(src || '') ? 'anonymous' : props.crossOrigin;
  return <img {...props} crossOrigin={crossOrigin} ref={assignRef} src={finalSrc} loading={loading} />;
});
CanvasImage.displayName = 'CanvasImage';


