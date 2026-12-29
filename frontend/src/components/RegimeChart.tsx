"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPrimitivePaneRenderer,
  type IPrimitivePaneView,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type ISeriesPrimitive,
  type PrimitivePaneViewZOrder,
  type SeriesAttachedParameter,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { Flag } from "lucide-react";
import type {
  CandlePoint,
  IntervalType,
  SegmentInfo,
  StateSummary,
} from "@/types/analysis";
import {
  describeStateRegime,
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
    // 座標は描画時に timeScale から動的に再計算
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view];
  }

  computeRects(): RegimeBandRect[] {
    if (!this.chart || this.segments.length === 0) return [];
    const timeScale = this.chart.timeScale();
    const visibleLogical = timeScale.getVisibleLogicalRange();
    if (!visibleLogical) return [];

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
  summaries: StateSummary[];
  labels: Record<number, string>;
}

export function RegimeChart({
  ticker,
  interval,
  candles,
  segments,
  summaries,
  labels,
}: RegimeChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const primitiveRef = useRef<RegimeBackgroundPrimitive | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const candleMapRef = useRef<Map<string, CandlePoint>>(new Map());

  const [hovered, setHovered] = useState<CandlePoint | null>(null);
  const [showMarkers, setShowMarkers] = useState<boolean>(true);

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
        scaleMargins: { top: 0.1, bottom: 0.24 },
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

    const markersPlugin = createSeriesMarkers(candleSeries, []);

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
    markersPluginRef.current = markersPlugin;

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
      markersPluginRef.current = null;
    };
  }, []);

  // チャート本体データ・JSTタイムフォーマット更新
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

    chart.applyOptions({
      localization: {
        timeFormatter: (time: Time) => {
          if (interval === "1h" && typeof time === "number") {
            return formatTimeValue(time, "1h");
          }
          return String(time);
        },
      },
      timeScale: {
        timeVisible: interval === "1h",
        secondsVisible: false,
        tickMarkFormatter:
          interval === "1h"
            ? (time: Time) => {
                if (typeof time === "number") {
                  const jst = new Date((time + 9 * 3600) * 1000);
                  const mm = String(jst.getUTCMonth() + 1).padStart(2, "0");
                  const dd = String(jst.getUTCDate()).padStart(2, "0");
                  const hh = String(jst.getUTCHours()).padStart(2, "0");
                  const min = String(jst.getUTCMinutes()).padStart(2, "0");
                  return `${mm}/${dd} ${hh}:${min}`;
                }
                return String(time);
              }
            : undefined,
      },
    });
    chart.timeScale().fitContent();
  }, [candles, segments, interval]);

  // 転換点マーカーの更新（ON/OFF・カスタムラベル反映）
  useEffect(() => {
    const plugin = markersPluginRef.current;
    if (!plugin) return;

    if (!showMarkers || segments.length <= 1) {
      plugin.setMarkers([]);
      return;
    }

    const transitionMarkers: SeriesMarker<Time>[] = segments
      .slice(1)
      .map((seg) => {
        const color = getRegimeColor(seg.state);
        const custom = labels[seg.state]?.trim();
        const shortLabel = custom ? custom.slice(0, 8) : `S${seg.state}`;
        return {
          time: seg.start_time as Time,
          position: "aboveBar" as const,
          color: color.dot,
          shape: "arrowDown" as const,
          text: `→ ${shortLabel}`,
        };
      });

    plugin.setMarkers(transitionMarkers);
  }, [segments, labels, showMarkers]);

  const activeCandle = hovered ?? candles[candles.length - 1] ?? null;
  const activeColor = activeCandle
    ? getRegimeColor(activeCandle.state)
    : null;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-lg">
      {/* レジーム色凡例バー＋転換点マーカートグル */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/90 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-400">背景色の凡例:</span>
          {summaries.map((item) => {
            const color = getRegimeColor(item.state);
            const custom = labels[item.state]?.trim();
            const autoDesc = describeStateRegime(item, summaries);
            return (
              <span
                key={item.state}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: color.badgeBg,
                  borderColor: color.badgeBorder,
                  color: color.text,
                }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: color.dot }}
                />
                <span>
                  {custom ? `${custom} (S${item.state})` : `State ${item.state}`}
                </span>
                <span className="text-[10px] opacity-85">({autoDesc})</span>
              </span>
            );
          })}
          <span className="text-[11px] text-slate-500">
            ※色・State番号の意味は銘柄・期間・特徴量ごとに毎回変わるため比較不可（売買シグナルではありません）
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowMarkers((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
            showMarkers
              ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
              : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
          }`}
        >
          <Flag className="h-3 w-3" />
          転換点マーカー: {showMarkers ? "ON" : "OFF"}
        </button>
      </div>

      {/* チャート本体＋左上リアルタイム凡例 */}
      <div className="relative">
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

        <div ref={containerRef} className="h-[500px] w-full" />
      </div>
    </div>
  );
}
