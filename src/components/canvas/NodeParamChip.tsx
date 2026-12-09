import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface NodeParamChipProps {
  /** 模块名，如 模型 / 比例 / 质量 / 格式 */
  label: string;
  /** 当前取值，显示在模块名右侧 */
  value: string;
  /** 向上弹出的选择面板宽度（px） */
  width?: number;
  disabled?: boolean;
  /** 弹出面板贴左还是贴右，最后一列贴右可避免超出浮层 */
  align?: 'left' | 'right';
  /** 触发按钮的额外类名 */
  className?: string;
  /** 弹出面板的额外类名 */
  popoverClassName?: string;
  /** 内容区无障碍标签，默认与 label 相同 */
  contentLabel?: string;
  /** 仅隐藏可见前缀标签，保留无障碍名称 */
  hideLabel?: boolean;
  children: React.ReactNode;
}

/**
 * 节点参数模块：一枚芯片 + 向上弹出的选择列表。
 * 节点浮层贴在画布底部，所以选择列表一律向上弹，避免超出视口。
 */
export const NodeParamChip: React.FC<NodeParamChipProps> = ({
  label,
  value,
  width = 240,
  disabled = false,
  align = 'left',
  className = '',
  popoverClassName = '',
  contentLabel,
  hideLabel = false,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className={`node-param-chip ${className}`.trim()} ref={rootRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open && !disabled}
        disabled={disabled}
        aria-label={`${label}：${value}`}
        onClick={() => setOpen((previous) => !previous)}
        className={`node-param-chip__trigger ${open ? 'is-open' : ''}`}
      >
        {!hideLabel && label && <span className="node-param-chip__label">{label}</span>}
        <span className="node-param-chip__value">{value}</span>
        <ChevronDown className={`node-param-chip__caret ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>
      {open && !disabled && (
        <div
          role="listbox"
          aria-label={contentLabel || label}
          style={{ width }}
          className={`node-param-popover nowheel nodrag nopan ${align === 'right' ? 'node-param-popover--right' : ''} ${popoverClassName}`.trim()}
          onWheel={(event) => event.stopPropagation()}
          onClick={(event) => {
            // 选中某一项后自动收起，避免挡住画布
            if ((event.target as HTMLElement).closest('.node-param-option, [data-close-popover]')) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

interface NodeParamOptionProps {
  selected?: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: React.ReactNode;
  /** 模型列表用左对齐的整行，其他用居中的小格子 */
  variant?: 'row' | 'tile';
}

export const NodeParamOption: React.FC<NodeParamOptionProps> = ({
  selected = false,
  disabled = false,
  title,
  onClick,
  children,
  variant = 'tile',
}) => (
  <button
    type="button"
    role="option"
    aria-selected={selected}
    aria-pressed={selected}
    disabled={disabled}
    title={title}
    onClick={onClick}
    className={`node-param-option node-param-option--${variant} ${selected ? 'is-selected' : ''}`}
  >
    <span className="truncate">{children}</span>
  </button>
);
