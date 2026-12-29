"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  Layers,
  ListChecks,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import { TIMEFRAME_PRESETS } from "@/components/ControlBar";
import {
  describeBatchRegime,
  formatTimeValue,
  getRegimeColor,
  parseTickerList,
} from "@/lib/regime";
import type {
  BatchAnalyzeResponse,
  BatchTickerResult,
  FeatureSetType,
} from "@/types/analysis";

const MAX_BATCH_TICKERS = 10;

const FEATURE_DESCRIPTIONS: Record<FeatureSetType, string> = {
  standard: "対数リターン・14期間ボラティリティ・20期間相対出来高",
  trend: "標準3指標 ＋ 25期間移動平均乖離率（トレンド重視）",
};

type SortKey = "input" | "trend" | "return_desc" | "win_rate_desc" | "bars_desc";

interface BatchRegimePanelProps {
  symbolsInput: string;
  timeframeId: string;
  featureSet: FeatureSetType;
  loading: boolean;
  error: string | null;
  data: BatchAnalyzeResponse | null;
  onSymbolsInputChange: (value: string) => void;
  onTimeframeChange: (id: string) => void;
  onFeatureSetChange: (value: FeatureSetType) => void;
  onRunBatch: (override?: {
    symbolsInput?: string;
    timeframeId?: string;
    featureSet?: FeatureSetType;
  }) => void;
  onSelectTicker: (ticker: string) => void;
}

export function BatchRegimePanel({
  symbolsInput,
  timeframeId,
  featureSet,
  loading,
  error,
  data,
  onSymbolsInputChange,
  onTimeframeChange,
  onFeatureSetChange,
  onRunBatch,
  onSelectTicker,
}: BatchRegimePanelProps) {
  const [sortKey, setSortKey] = useState<SortKey>("input");
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  const parsedTickers = useMemo(
    () => parseTickerList(symbolsInput),
    [symbolsInput]
  );
  const isOverLimit = parsedTickers.length > MAX_BATCH_TICKERS;

  const sortedResults = useMemo(() => {
    if (!data) return [];
    const items = data.results.map((item, idx) => ({ item, idx }));
    if (sortKey === "input") {
      return items.map((x) => x.item);
    }
    return [...items]
      .sort((a, b) => {
        if (a.item.status !== b.item.status) {
          return a.item.status === "ok" ? -1 : 1;
        }
        if (a.item.status !== "ok" || b.item.status !== "ok") {
          return a.idx - b.idx;
        }
        if (sortKey === "trend") {
          const rankA = describeBatchRegime(
            a.item.avg_return_pct ?? 0,
            a.item.volatility_pct ?? 0,
            a.item.weighted_volatility_pct ?? 0,
            a.item.total_states ?? 1
          ).trendRank;
          const rankB = describeBatchRegime(
            b.item.avg_return_pct ?? 0,
            b.item.volatility_pct ?? 0,
            b.item.weighted_volatility_pct ?? 0,
            b.item.total_states ?? 1
          ).trendRank;
          if (rankA !== rankB) return rankA - rankB;
          return (b.item.avg_return_pct ?? 0) - (a.item.avg_return_pct ?? 0);
        }
        if (sortKey === "return_desc") {
          return (b.item.avg_return_pct ?? 0) - (a.item.avg_return_pct ?? 0);
        }
        if (sortKey === "win_rate_desc") {
          return (b.item.win_rate_pct ?? 0) - (a.item.win_rate_pct ?? 0);
        }
        return (
          (b.item.current_segment_bars ?? 0) -
          (a.item.current_segment_bars ?? 0)
        );
      })
      .map((x) => x.item);
  }, [data, sortKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOverLimit || parsedTickers.length === 0) return;
    onRunBatch();
  };

  const handleCopyShareUrl = () => {
    if (typeof window === "undefined" || parsedTickers.length === 0) return;
    const tf =
      TIMEFRAME_PRESETS.find((t) => t.id === timeframeId) ??
      TIMEFRAME_PRESETS[0];
    const params = new URLSearchParams({
      mode: "batch",
      symbols: parsedTickers.map((t) => t.replace(/\.T$/i, "")).join(","),
      period: tf.period,
      features: featureSet,
    });
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    void navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 一括入力コントロールバー */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg backdrop-blur"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          {/* 複数銘柄入力 */}
          <div className="flex-1 min-w-[260px]">
            <label
              htmlFor="batch-symbols-input"
              className="mb-1.5 flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              <span className="flex items-center gap-1.5">
                <ListChecks className="h-3.5 w-3.5 text-sky-400" />
                銘柄コード（複数入力可）
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[11px] font-mono ${
                  isOverLimit
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-slate-800 text-slate-300"
                }`}
              >
                {parsedTickers.length} / {MAX_BATCH_TICKERS} 銘柄
              </span>
            </label>
            <textarea
              id="batch-symbols-input"
              rows={2}
              value={symbolsInput}
              onChange={(e) => onSymbolsInputChange(e.target.value)}
              placeholder="カンマ・空白・改行区切りで入力（例: 3549, 2685, 7729）"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-400">
                日本株は素入力で自動 <code className="text-sky-300">.T</code>{" "}
                補完・重複除去されます（上限 {MAX_BATCH_TICKERS} 銘柄）
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    const sample = "3549, 2685, 7729";
                    onSymbolsInputChange(sample);
                    onRunBatch({ symbolsInput: sample });
                  }}
                  className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
                >
                  例: 3549, 2685, 7729
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    const sample = "7203, ^N225, NVDA, 9984";
                    onSymbolsInputChange(sample);
                    onRunBatch({ symbolsInput: sample });
                  }}
                  className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-[11px] text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
                >
                  主要4銘柄
                </button>
              </div>
            </div>
            {isOverLimit && (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-1.5 text-xs text-rose-200"
              >
                一度に解析できる上限（{MAX_BATCH_TICKERS}
                銘柄）を超えています（現在 {parsedTickers.length}
                銘柄）。{MAX_BATCH_TICKERS}銘柄以内にしてください。
              </p>
            )}
          </div>

          {/* 期間・足種セレクタ */}
          <div className="w-full lg:w-52">
            <label
              htmlFor="batch-timeframe-select"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              期間・足種
            </label>
            <select
              id="batch-timeframe-select"
              value={timeframeId}
              disabled={loading}
              onChange={(e) => {
                const nextId = e.target.value;
                onTimeframeChange(nextId);
                if (!isOverLimit && parsedTickers.length > 0) {
                  onRunBatch({ timeframeId: nextId });
                }
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-60"
            >
              {TIMEFRAME_PRESETS.map((tf) => (
                <option key={tf.id} value={tf.id}>
                  {tf.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-slate-500">
              変更すると自動で再解析します
            </p>
          </div>

          {/* 特徴量セット切替 */}
          <div className="w-full lg:w-72">
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              特徴量セット
            </span>
            <div className="grid grid-cols-2 rounded-lg border border-slate-700 bg-slate-950 p-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  if (featureSet === "standard") return;
                  onFeatureSetChange("standard");
                  if (!isOverLimit && parsedTickers.length > 0) {
                    onRunBatch({ featureSet: "standard" });
                  }
                }}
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
                disabled={loading}
                onClick={() => {
                  if (featureSet === "trend") return;
                  onFeatureSetChange("trend");
                  if (!isOverLimit && parsedTickers.length > 0) {
                    onRunBatch({ featureSet: "trend" });
                  }
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  featureSet === "trend"
                    ? "bg-sky-500/25 text-sky-300 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                トレンド重視
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {FEATURE_DESCRIPTIONS[featureSet]}
            </p>
          </div>

          {/* 実行ボタン */}
          <div className="flex w-full flex-col gap-2 lg:w-auto lg:pt-5">
            <button
              type="submit"
              disabled={loading || isOverLimit || parsedTickers.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-md shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
            >
              <Play className="h-4 w-4 fill-current" />
              {loading ? "一括解析中..." : "一括解析実行"}
            </button>
            <button
              type="button"
              disabled={parsedTickers.length === 0 || isOverLimit}
              onClick={handleCopyShareUrl}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100 disabled:opacity-50"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  URLをコピーしました
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  共有URLをコピー
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* エラーバナー */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* 初回ローディング（結果未取得時） */}
      {loading && !data && (
        <div className="flex min-h-[260px] items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 text-sm text-sky-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>複数銘柄の相場レジームを一括解析中...</span>
        </div>
      )}

      {/* 一括確認テーブル（再解析中も領域維持＋オーバーレイ） */}
      {data && (
        <div className="relative rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-slate-950/60 backdrop-blur-[2px]">
              <div className="flex items-center gap-2.5 rounded-lg border border-sky-500/40 bg-slate-900/95 px-4 py-2.5 text-sm font-medium text-sky-300 shadow-xl">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>一括解析を更新中...</span>
              </div>
            </div>
          )}

          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  一括レジーム確認結果（{data.results.length}銘柄）
                </h2>
                <span className="text-xs text-slate-400">
                  行をクリックすると単銘柄チャートへ遷移します
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                ※色・State番号の意味は銘柄・期間・特徴量ごとに毎回変わるため比較不可（売買シグナルではありません）
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="batch-sort-select"
                className="text-xs text-slate-400"
              >
                並び替え:
              </label>
              <select
                id="batch-sort-select"
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
              >
                <option value="input">入力順</option>
                <option value="trend">傾向順（上昇→下落）</option>
                <option value="return_desc">平均リターン降順</option>
                <option value="win_rate_desc">勝率降順</option>
                <option value="bars_desc">継続本数降順</option>
              </select>
            </div>
          </div>

          {/* モバイル横スクロール示唆 */}
          <div className="mb-2 flex items-center justify-end text-[11px] text-sky-300/80 md:hidden">
            <span>← 左右にスクロールして全項目を表示 →</span>
          </div>

          <div className="relative">
            <div className="overflow-x-auto rounded-lg border border-slate-800/70">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead className="bg-slate-950/70">
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="sticky left-0 z-10 bg-slate-950/95 px-3 py-2.5">
                      銘柄コード
                    </th>
                    <th className="px-3 py-2.5">現在State・性質</th>
                    <th className="px-3 py-2.5">継続本数 / 開始日</th>
                    <th className="px-3 py-2.5 text-right">平均リターン</th>
                    <th className="px-3 py-2.5 text-right">勝率</th>
                    <th className="px-3 py-2.5 text-right">出現割合</th>
                    <th className="px-3 py-2.5 text-right">データ本数</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {sortedResults.map((row: BatchTickerResult) => {
                    if (row.status === "error") {
                      return (
                        <tr key={row.ticker} className="bg-rose-950/20">
                          <td className="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 font-mono font-bold text-rose-300">
                            {row.ticker}
                          </td>
                          <td
                            colSpan={6}
                            className="px-3 py-3 text-xs text-rose-200"
                          >
                            <div className="flex items-center gap-2">
                              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                              <span>{row.error ?? "取得に失敗しました"}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const stateId = row.current_state ?? 0;
                    const color = getRegimeColor(stateId);
                    const { label: regimeDesc } = describeBatchRegime(
                      row.avg_return_pct ?? 0,
                      row.volatility_pct ?? 0,
                      row.weighted_volatility_pct ?? 0,
                      row.total_states ?? 1
                    );
                    const isLowBars = (row.total_bars ?? 0) < 300;

                    return (
                      <tr
                        key={row.ticker}
                        onClick={() => onSelectTicker(row.ticker)}
                        className="group cursor-pointer transition hover:bg-sky-500/10"
                      >
                        <td className="sticky left-0 z-10 bg-slate-900/95 px-3 py-3 font-mono font-bold text-slate-100 group-hover:bg-slate-800/95 group-hover:text-sky-300">
                          <span className="inline-flex items-center gap-1">
                            {row.ticker}
                            <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:text-sky-400" />
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold"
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
                              State {stateId}
                            </span>
                            <span className="text-slate-200 font-medium">
                              （{regimeDesc}）
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-slate-200">
                          <span className="font-semibold text-sky-300">
                            {(row.current_segment_bars ?? 0).toLocaleString()}本
                          </span>
                          <span className="ml-2 text-slate-400">
                            (
                            {row.current_segment_start != null
                              ? formatTimeValue(
                                  row.current_segment_start,
                                  data.interval
                                )
                              : "-"}
                            〜)
                          </span>
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-semibold ${
                            (row.avg_return_pct ?? 0) >= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {(row.avg_return_pct ?? 0) >= 0 ? "+" : ""}
                          {(row.avg_return_pct ?? 0).toFixed(3)}%
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-sky-300">
                          {(row.win_rate_pct ?? 0).toFixed(1)}%
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-200">
                          {(row.appearance_ratio_pct ?? 0).toFixed(1)}%
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-200">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <span>
                              {(row.total_bars ?? 0).toLocaleString()}本
                            </span>
                            {isLowBars && (
                              <span
                                title="データ点数が300本未満のため統計は参考程度にご覧ください"
                                className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-300"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                統計は参考程度
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* モバイル右端フェード示唆 */}
            <div className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-lg bg-gradient-to-l from-slate-900/90 to-transparent md:hidden" />
          </div>
        </div>
      )}
    </div>
  );
}
