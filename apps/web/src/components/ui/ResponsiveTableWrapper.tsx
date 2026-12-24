"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface TableScrollMetrics {
  hasOverflow: boolean;
  canScrollLeft: boolean;
  canScrollRight: boolean;
  scrollWidth: number;
}

interface ResponsiveTableWrapperProps {
  children: React.ReactNode;
  className?: string;
  scrollClassName?: string;
  variant?: "auto" | "dark";
  onScrollMetricsChange?: (metrics: TableScrollMetrics) => void;
}

export function ResponsiveTableWrapper({
  children,
  className = "",
  scrollClassName = "",
  variant = "auto",
  onScrollMetricsChange,
}: ResponsiveTableWrapperProps) {
  const topScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const isSyncingScrollRef = useRef(false);
  const dragStateRef = useRef<{
    isDragging: boolean;
    startX: number;
    scrollLeft: number;
  }>({ isDragging: false, startX: 0, scrollLeft: 0 });
  const metricsCallbackRef = useRef(onScrollMetricsChange);
  metricsCallbackRef.current = onScrollMetricsChange;

  const [scrollMetrics, setScrollMetrics] = useState<TableScrollMetrics>({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
    scrollWidth: 0,
  });

  const updateScrollMetrics = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    const canScrollLeft = el.scrollLeft > 2;
    const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    const next: TableScrollMetrics = {
      hasOverflow,
      canScrollLeft,
      canScrollRight,
      scrollWidth: el.scrollWidth,
    };

    setScrollMetrics((prev) => {
      if (
        prev.hasOverflow === next.hasOverflow &&
        prev.canScrollLeft === next.canScrollLeft &&
        prev.canScrollRight === next.canScrollRight &&
        prev.scrollWidth === next.scrollWidth
      ) {
        return prev;
      }
      return next;
    });
    metricsCallbackRef.current?.(next);
  }, []);

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    updateScrollMetrics();

    const ro = new ResizeObserver(() => updateScrollMetrics());
    ro.observe(el);
    if (el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }

    const mo = new MutationObserver(() => {
      requestAnimationFrame(updateScrollMetrics);
    });
    mo.observe(el, { childList: true, subtree: true });

    window.addEventListener("resize", updateScrollMetrics);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", updateScrollMetrics);
    };
  }, [updateScrollMetrics]);

  const handleTopScroll = () => {
    if (isSyncingScrollRef.current) return;
    const topEl = topScrollRef.current;
    const tableEl = tableScrollRef.current;
    if (!topEl || !tableEl) return;
    isSyncingScrollRef.current = true;
    tableEl.scrollLeft = topEl.scrollLeft;
    updateScrollMetrics();
    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const handleTableScroll = () => {
    if (isSyncingScrollRef.current) return;
    const topEl = topScrollRef.current;
    const tableEl = tableScrollRef.current;
    if (!tableEl) return;
    if (topEl) {
      isSyncingScrollRef.current = true;
      topEl.scrollLeft = tableEl.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingScrollRef.current = false;
      });
    }
    updateScrollMetrics();
  };

  const scrollTableBy = (delta: number) => {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: "smooth" });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollMetrics.hasOverflow) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea, label, [data-dropdown-container]")) {
      return;
    }
    const el = tableScrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      isDragging: true,
      startX: e.pageX,
      scrollLeft: el.scrollLeft,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.isDragging) return;
    const el = tableScrollRef.current;
    if (!el) return;
    const dx = e.pageX - state.startX;
    if (Math.abs(dx) > 5) {
      el.scrollLeft = state.scrollLeft - dx;
    }
  };

  const handleMouseUpOrLeave = () => {
    dragStateRef.current.isDragging = false;
  };

  const isDarkVariant = variant === "dark";
  const barClasses = isDarkVariant
    ? "border-b border-[#1f232e] bg-[#161822]/90 text-slate-400"
    : "border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#161924]/90 text-slate-500 dark:text-slate-400";
  const btnClasses = isDarkVariant
    ? "border-[#232733] bg-[#12141c] text-slate-200 hover:border-amber-500/60 hover:text-amber-400"
    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-[#12141c] text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-400";

  return (
    <div className={`w-full ${className}`}>
      {scrollMetrics.hasOverflow && (
        <div className={`px-3.5 py-2 flex flex-col gap-1.5 ${barClasses}`}>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium flex items-center gap-1.5 min-w-0 truncate">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
              <span className="truncate">
                Swipe, drag, or use arrows to scroll columns
              </span>
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollTableBy(-260)}
                disabled={!scrollMetrics.canScrollLeft}
                className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer text-[11px] font-semibold ${btnClasses}`}
                title="Scroll table left"
                aria-label="Scroll table left"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Left</span>
              </button>
              <button
                type="button"
                onClick={() => scrollTableBy(260)}
                disabled={!scrollMetrics.canScrollRight}
                className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer text-[11px] font-semibold ${btnClasses}`}
                title="Scroll table right"
                aria-label="Scroll table right"
              >
                <span className="hidden sm:inline">Right</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={topScrollRef}
            onScroll={handleTopScroll}
            className="crm-table-scroll overflow-x-auto overflow-y-hidden w-full"
          >
            <div style={{ width: `${scrollMetrics.scrollWidth}px`, height: "1px" }} />
          </div>
        </div>
      )}

      <div
        ref={tableScrollRef}
        onScroll={handleTableScroll}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className={`crm-table-scroll overflow-x-auto overscroll-x-contain w-full relative ${
          scrollMetrics.hasOverflow ? "cursor-grab active:cursor-grabbing" : ""
        } ${scrollClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
