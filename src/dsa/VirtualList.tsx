import React, { useEffect, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  rowHeight: number;
  overscan?: number;
  renderRow: (item: T, index: number) => React.ReactNode;
  emptyState?: React.ReactNode;
  className?: string;
}

/**
 * Windowed virtualized list rendering O(visibleRows) DOM nodes regardless of dataset size.
 * Uses block layout + flex-1 min-h-0 so Flexbox parents never collapse the scroll height.
 */
export function VirtualList<T>({
  items,
  rowHeight,
  overscan = 6,
  renderRow,
  emptyState,
  className,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewHeight, setViewHeight] = useState(400);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setViewHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (items.length === 0) {
    return <div className={className}>{emptyState}</div>;
  }

  const totalHeight = items.length * rowHeight;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIdx = Math.min(
    items.length - 1,
    Math.ceil((scrollTop + viewHeight) / rowHeight) + overscan
  );

  const visible: React.ReactNode[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    visible.push(
      <div
        key={i}
        style={{
          position: 'absolute',
          top: i * rowHeight,
          left: 0,
          right: 4,
          height: rowHeight - 4,
        }}
      >
        {renderRow(items[i], i)}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      style={{
        display: 'block',
        position: 'relative',
        overflowY: 'auto',
        flex: 1,
        minHeight: 0,
      }}
    >
      <div style={{ position: 'relative', height: totalHeight, width: '100%' }}>{visible}</div>
    </div>
  );
}
