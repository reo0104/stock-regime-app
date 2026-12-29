"use client";

import React from "react";
import { Play, Sparkles, TrendingUp, Layers } from "lucide-react";
import type {
  FeatureSetType,
  IntervalType,
  PeriodType,
} from "@/types/analysis";

export interface TimeframePreset {
  id: string;
  label: string;
  period: PeriodType;
  interval: IntervalType;
}

export const TICKER_PRESETS = [
  { code: "7203.T", label: "7203.T (トヨタ)" },
  { code: "^N225", label: "^N225 (日経平均)" },
  { code: "NVDA", label: "NVDA" },
  { code: "9984.T", label: "9984.T (SBG)" },
] as const;

export const TIMEFRAME_PRESETS: TimeframePreset[] = [
  { id: "1d-5y", label: "日足 5年 [推奨]", period: "5y", interval: "1d" },
  { id: "1d-10y", label: "日足 10年", period: "10y", interval: "1d" },
  { id: "1d-3y", label: "日足 3年", period: "3y", interval: "1d" },
  { id: "1h-6mo", label: "1時間足 半年", period: "6mo", interval: "1h" },
];

interface ControlBarProps {
  ticker: string;
  timeframeId: string;
  featureSet: FeatureSetType;
  loading: boolean;
  onTickerChange: (value: string) => void;
  onTimeframeChange: (id: string) => void;
  onFeatureSetChange: (value: FeatureSetType) => void;
  onAnalyze: (override?: {
    ticker?: string;
    timeframeId?: string;
    featureSet?: FeatureSetType;
  }) => void;
}

export function ControlBar({
  ticker,
  timeframeId,
  featureSet,
  loading,
  onTickerChange,
  onTimeframeChange,
  onFeatureSetChange,
  onAnalyze,
}: ControlBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAnalyze();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg backdrop-blur"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        {/* 銘柄コード入力 */}
        <div className="flex-1 min-w-[220px]">
          <label
            htmlFor="ticker-input"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
            銘柄コード
          </label>
          <input
            id="ticker-input"
            type="text"
            value={ticker}
            onChange={(e) => onTickerChange(e.target.value)}
            placeholder="例: 7203.T, NVDA, ^N225"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TICKER_PRESETS.map((preset) => {
              const active =
                ticker.trim().toUpperCase() === preset.code.toUpperCase();
              return (
                <button
                  key={preset.code}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    onTickerChange(preset.code);
                    onAnalyze({ ticker: preset.code });
                  }}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                    active
                      ? "border border-sky-500/60 bg-sky-500/20 text-sky-300"
                      : "border border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 期間・足種セレクタ */}
        <div className="w-full lg:w-52">
          <label
            htmlFor="timeframe-select"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400"
          >
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            期間・足種
          </label>
          <select
            id="timeframe-select"
            value={timeframeId}
            onChange={(e) => onTimeframeChange(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            {TIMEFRAME_PRESETS.map((tf) => (
              <option key={tf.id} value={tf.id}>
                {tf.label}
              </option>
            ))}
          </select>
        </div>

        {/* 特徴量セット切替 */}
        <div className="w-full lg:w-64">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            特徴量セット
          </span>
          <div className="grid grid-cols-2 rounded-lg border border-slate-700 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => onFeatureSetChange("standard")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                featureSet === "standard"
                  ? "bg-sky-500/25 text-sky-300 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              標準
            </button>
            <button
              type="button"
              onClick={() => onFeatureSetChange("trend")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                featureSet === "trend"
                  ? "bg-sky-500/25 text-sky-300 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              トレンド重視
            </button>
          </div>
        </div>

        {/* 解析実行ボタン */}
        <div className="w-full lg:w-auto">
          <button
            type="submit"
            disabled={loading || !ticker.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-md shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
          >
            <Play className="h-4 w-4 fill-current" />
            {loading ? "解析中..." : "解析実行"}
          </button>
        </div>
      </div>
    </form>
  );
}
