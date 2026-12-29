"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesPrimitive,
  type PrimitivePaneViewZOrder,
  type SeriesAttachedParameter,
  type Time,
} from "lightweight-charts";
import type { CandlePoint, IntervalType, SegmentInfo } from "@/types/analysis";
import {
  formatTimeValue,
  getRegimeColor,
  getStateDisplayName,
} from "@/lib/regime";

interface RegimeBandRect {
  x1: number;
  x2: number;
  color: string;
}

class RegimeBackgroundRenderer implements IPrimitivePaneRenderer {
  private readonly rects: RegimeBandRect[];

  constructor(rects: RegimeBandRect[]) {
    this.rects = rects;
  }

  draw(target: Parameters<IPrimitivePaneRenderer["draw"]>[0]): void {
    target.useMediaCoordinateSpace(({ context, mediaSize }) => {
      for (const rect of this.rects) {
        const width = rect.x2 - rect.x1;
        if (width <= 0) continue;
        context.fillStyle = rect.color;
        context.fillRect(rect.x1, 0, width, mediaSize.height);
      }
    });
  }
}

class RegimeBackgroundPaneView implements IPrimitivePaneView {
  private readonly source: RegimeBackgroundPrimitive;

  constructor(source: RegimeBackgroundPrimitive) {
    this.source = source;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return "bottom";
  }

  renderer(): IPrimitivePaneRenderer {
    return new RegimeBackgroundRenderer(this.source.computeRects());
  }
}

/**
 * Lightweight Charts v5 の ISeriesPrimitive を用いて、
 * レジーム区間ごとの半透明背景帯をズーム・パンに完全追従させて描画するプラグイン。
 */
class RegimeBackgroundPrimitive implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null;
  private requestUpdate: (() => void) | null = null;
  private segments: SegmentInfo[];
  private timeToIndex: Map<string, number>;
  private readonly view: RegimeBackgroundPaneView;

  constructor(segments: SegmentInfo[], candles: CandlePoint[]) {
    this.segments = segments;
    this.timeToIndex = new Map(candles.map((c, idx) => [String(c.time), idx]));
    this.view = new RegimeBackgroundPaneView(this);
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart as IChartApi;
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.chart = null;
    this.requestUpdate = null;
  }

  updateData(segments: SegmentInfo[], candles: CandlePoint[]): void {
    this.segments = segments;
    this.timeToIndex = new Map(candles.map((c, idx) => [String(c.time), idx]));
    this.requestUpdate?.();
  }

  updateAllViews(): void {
    // 座標は描画時に timeScale から動的に再計算するため追加キャッシュ不要
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }

  computeRects(): RegimeBandRect[] {
    if (!this.chart || this.segments.length === 0) return [];
    const timeScale = this.chart.timeScale();
    const visibleLogical = timeScale.getVisibleLogicalRange();
    if (!visibleLogical) return [];

    // 1バーあたりの幅(px)を推定して帯の継ぎ目に隙間が出ないようにする
    const firstIdx = Math.max(0, Math.floor(visibleLogical.from));
    const xA = timeScale.logicalToCoordinate(firstIdx as unknown as never);
    const xB = timeScale.logicalToCoordinate(
      (firstIdx + 1) as unknown as never
    );
    const halfBar =
      xA !== null && xB !== null ? Math.max(1, Math.abs(xB - xA) / 2) : 3;

    const rects: RegimeBandRect[] = [];
    for (const seg of this.segments) {
      const startIdx = this.timeToIndex.get(String(seg.start_time));
      const endIdx = this.timeToIndex.get(String(seg.end_time));
      if (startIdx === undefined || endIdx === undefined) continue;

      if (endIdx < visibleLogical.from - 2 || startIdx > visibleLogical.to + 2) {
        continue;
      }

      const xStart = timeScale.logicalToCoordinate(
        startIdx as unknown as never
      );
      const xEnd = timeScale.logicalToCoordinate(endIdx as unknown as never);
      if (xStart === null || xEnd === null) continue;

      rects.push({
        x1: xStart - halfBar,
        x2: xEnd + halfBar,
        color: getRegimeColor(seg.state).bg,
      });
    }
    return rects;
  }
}

interface RegimeChartProps {
  ticker: string;
  interval: IntervalType;
  candles: CandlePoint[];
  segments: SegmentInfo[];
  labels: Record<number, string>;
}

export function RegimeChart({
  ticker,
  interval,
  candles,
  segments,
  labels,
}: RegimeChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const primitiveRef = useRef<RegimeBackgroundPrimitive | null>(null);
  const candleMapRef = useRef<Map<string, CandlePoint>>(new Map());

  const [hovered, setHovered] = useState<CandlePoint | null>(null);

  // チャート初期化（マウント時のみ）
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "#0f172a" },
        textColor: "#94a3b8",
      },
      grid: {
        vertLines: { color: "rgba(51, 65, 85, 0.35)" },
        horzLines: { color: "rgba(51, 65, 85, 0.35)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(148, 163, 184, 0.5)" },
        horzLine: { color: "rgba(148, 163, 184, 0.5)" },
      },
      rightPriceScale: {
        borderColor: "#1e293b",
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: "#1e293b",
        timeVisible: true,
        secondsVisible: false,
      },
      width: container.clientWidth,
      height: 500,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderUpColor: "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
    });

    chart.priceScale("volume").applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    const primitive = new RegimeBackgroundPrimitive([], []);
    candleSeries.attachPrimitive(primitive);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      const key = String(param.time);
      const found = candleMapRef.current.get(key) ?? null;
      setHovered(found);
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    primitiveRef.current = primitive;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      primitiveRef.current = null;
    };
  }, []);

  // データ更新（銘柄変更・状態マージ時に即時反映）
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    const primitive = primitiveRef.current;
    if (!chart || !candleSeries || !volumeSeries || !primitive) return;

    candleMapRef.current = new Map(candles.map((c) => [String(c.time), c]));

    const candleData: CandlestickData<Time>[] = candles.map((c) => ({
      time: c.time as Time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const volumeData: HistogramData<Time>[] = candles.map((c) => ({
      time: c.time as Time,
      value: c.volume,
      color: getRegimeColor(c.state).volume,
    }));

    candleSeries.setData(candleData);
    volumeSeries.setData(volumeData);
    primitive.updateData(segments, candles);

    chart.timeScale().applyOptions({
      timeVisible: interval === "1h",
      secondsVisible: false,
    });
    chart.timeScale().fitContent();
  }, [candles, segments, interval]);

  const activeCandle = hovered ?? candles[candles.length - 1] ?? null;
  const activeColor = activeCandle
    ? getRegimeColor(activeCandle.state)
    : null;

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-lg">
      {/* 左上リアルタイム凡例オーバーレイ */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-800/90 bg-slate-950/85 px-3 py-1.5 text-xs backdrop-blur">
        <span className="font-bold text-slate-100">{ticker}</span>
        {activeCandle && activeColor && (
          <>
            <span className="font-mono text-slate-400">
              {formatTimeValue(activeCandle.time, interval)}
            </span>
            <span className="font-mono text-slate-300">
              O:{activeCandle.open.toLocaleString()}
            </span>
            <span className="font-mono text-slate-300">
              H:{activeCandle.high.toLocaleString()}
            </span>
            <span className="font-mono text-slate-300">
              L:{activeCandle.low.toLocaleString()}
            </span>
            <span className="font-mono font-semibold text-slate-100">
              C:{activeCandle.close.toLocaleString()}
            </span>
            <span className="font-mono text-slate-400">
              Vol:{activeCandle.volume.toLocaleString()}
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold"
              style={{
                backgroundColor: activeColor.badgeBg,
                borderColor: activeColor.badgeBorder,
                color: activeColor.text,
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeColor.dot }}
              />
              {getStateDisplayName(activeCandle.state, labels)}
            </span>
          </>
        )}
      </div>

      {/* チャート描画領域 */}
      <div ref={containerRef} className="h-[500px] w-full" />
    </div>
  );
}
