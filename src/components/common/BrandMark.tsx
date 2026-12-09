import React from 'react';

/**
 * 应象品牌标记（螺旋环 + 底部圆点）。
 * 路径数据来自 `应象反白_logo.svg`，改为 currentColor 以适配深浅主题。
 */
export const BRAND_MARK_VIEWBOX = '-24 -24 776 776';

/** 外环带（底部开口，为圆点让位） */
export const BRAND_MARK_RING_OUTER =
  'M87.94,281.81C134.4,124.94,303.72,37.32,459.9,92.78c141.34,50.2,220.56,203.18,180.3,347.66-26.4,94.76-97.38,164.86-183.65,194.57-6.44,2.22-10,9.1-8.06,15.63l14.39,48.57c2.05,6.94,9.47,10.79,16.33,8.47,110.38-37.29,201.25-126.83,234.6-248,51.7-187.87-55.97-385.01-241.96-443.1C278.19-43.89,72.42,66.35,15,260.21c-55.65,187.87,48.31,385.75,232.58,447.63,6.85,2.3,14.26-1.55,16.31-8.48l14.38-48.54c1.94-6.54-1.63-13.43-8.09-15.64-144.68-49.54-226.09-205.39-182.26-353.37Z';

/** 内环带 */
export const BRAND_MARK_RING_INNER =
  'M250.17,382.01c19.29,65.12,90.09,101.22,154.81,77.02,53.91-20.15,85.74-77.53,74.23-133.92-8.34-40.85-36.32-71.77-71.47-86.04-6.05-2.46-9.23-9.12-7.37-15.38l14.41-48.64c2.12-7.16,9.89-10.88,16.88-8.25,55.48,20.91,100.83,66.79,118.43,128.18,29.54,103.04-31.55,211.99-134.85,240.62-101.66,28.18-207.92-30.43-238-131.99-29.09-98.21,23.44-201.54,117.92-236.94,6.99-2.62,14.74,1.1,16.86,8.26l14.42,48.67c1.84,6.22-1.24,12.92-7.25,15.34-55.76,22.47-86.42,84.28-69.01,143.07Z';

export const BRAND_MARK_DOT = { cx: 363.37, cy: 683.62, r: 42.96 };

export type BrandMarkVariant = 'solid' | 'outline';

interface BrandMarkProps {
  variant?: BrandMarkVariant;
  className?: string;
  /** 描边模式下每个环带的线宽（viewBox 单位，配合 vectorEffect 可保持屏幕等宽细线） */
  strokeWidth?: number;
  vectorEffect?: 'non-scaling-stroke' | 'none';
  title?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  variant = 'solid',
  className = '',
  strokeWidth = 22,
  vectorEffect,
  title,
}) => {
  const isOutline = variant === 'outline';
  const shapeProps = isOutline
    ? {
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinejoin: 'round' as const,
        strokeLinecap: 'round' as const,
        ...(vectorEffect ? { vectorEffect } : {}),
      }
    : { fill: 'currentColor', stroke: 'none' };
  const dotProps = isOutline
    ? {
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        ...(vectorEffect ? { vectorEffect } : {}),
      }
    : { fill: 'currentColor' };

  return (
    <svg
      viewBox={BRAND_MARK_VIEWBOX}
      className={className}
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path d={BRAND_MARK_RING_OUTER} {...shapeProps} className="brand-mark__ring brand-mark__ring--outer" />
      <path d={BRAND_MARK_RING_INNER} {...shapeProps} className="brand-mark__ring brand-mark__ring--inner" />
      <circle
        cx={BRAND_MARK_DOT.cx}
        cy={BRAND_MARK_DOT.cy}
        r={BRAND_MARK_DOT.r}
        {...dotProps}
        className="brand-mark__dot"
      />
    </svg>
  );
};

export default BrandMark;
