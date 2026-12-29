"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  HelpCircle,
  Loader2,
} from "lucide-react";
import { ControlBar, TIMEFRAME_PRESETS } from "@/components/ControlBar";
import { CurrentRegimeCard } from "@/components/CurrentRegimeCard";
import { HelpModal } from "@/components/HelpModal";
import { RegimeChart } from "@/components/RegimeChart";
import { RegimeSummaryTable } from "@/components/RegimeSummaryTable";
import { analyzeStock } from "@/lib/api";
import {
  applyStateMergeMap,
  formatJstTimestamp,
  normalizeTickerInput,
} from "@/lib/regime";
import type { AnalyzeResponse, FeatureSetType } from "@/types/analysis";

export default function HomePage() {
  const [ticker, setTicker] = useState<string>("7203.T");
  const [timeframeId, setTimeframeId] = useState<string>("1d-5y");
  const [featureSet, setFeatureSet] = useState<FeatureSetType>("standard");

  const [rawData, setRawData] = useState<AnalyzeResponse | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [customLabels, setCustomLabels] = useState<Record<number, string>>({});
  const [mergeMap, setMergeMap] = useState<Record<number, number>>({});
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);

  const runAnalysis = useCallback(
    async (override?: {
      ticker?: string;
      timeframeId?: string;
      featureSet?: FeatureSetType;
    }) => {
      const rawInput = (override?.ticker ?? ticker).trim();
      const targetTicker = normalizeTickerInput(rawInput);
      const targetTfId = override?.timeframeId ?? timeframeId;
      const targetFeature = override?.featureSet ?? featureSet;

      if (!targetTicker) {
        setError("銘柄コードを入力してください。");
        setRawData(null);
        setLastUpdatedAt(null);
        return;
      }

      // 素入力（7203, 619A 等）が .T 補完された場合は入力欄にも反映
      if (targetTicker !== rawInput) {
        setTicker(targetTicker);
      }

      const tf =
        TIMEFRAME_PRESETS.find((t) => t.id === targetTfId) ??
        TIMEFRAME_PRESETS[0];

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const result = await analyzeStock(
          {
            ticker: targetTicker,
            period: tf.period,
            interval: tf.interval,
            feature_set: targetFeature,
          },
          controller.signal
        );
        setRawData(result);
        setTicker(result.ticker);
        setLastUpdatedAt(formatJstTimestamp(new Date()));
        setCustomLabels({});
        setMergeMap({});
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        // エラー時は前回結果と取得時刻をクリアして誤認を防止
        setRawData(null);
        setLastUpdatedAt(null);
        setError(
          err instanceof Error
            ? err.message
            : "解析リクエストに失敗しました。"
        );
      } finally {
        setLoading(false);
      }
    },
    [ticker, timeframeId, featureSet]
  );

  // 初回アクセス時にデフォルト銘柄（7203.T, 日足5年, 標準）を自動解析
  useEffect(() => {
    void runAnalysis({
      ticker: "7203.T",
      timeframeId: "1d-5y",
      featureSet: "standard",
    });
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayData = useMemo(() => {
    if (!rawData) return null;
    return applyStateMergeMap(rawData, mergeMap);
  }, [rawData, mergeMap]);

  const currentSummary = useMemo(() => {
    if (!displayData) return undefined;
    return displayData.summaries.find(
      (s) => s.state === displayData.current_state
    );
  }, [displayData]);

  const currentSegment = useMemo(() => {
    if (!displayData || displayData.segments.length === 0) return undefined;
    return displayData.segments[displayData.segments.length - 1];
  }, [displayData]);

  const handleLabelChange = (stateId: number, label: string) => {
    setCustomLabels((prev) => ({
      ...prev,
      [stateId]: label,
    }));
  };

  const handleMergeStates = (targetState: number, sourceState: number) => {
    if (targetState === sourceState) return;
    setMergeMap((prev) => ({
      ...prev,
      [sourceState]: targetState,
    }));
  };

  const handleResetMerge = () => {
    setMergeMap({});
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8">
      {/* ヘッダー */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/40">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-100">
              HUE 相場レジーム自動色分けチャート
            </h1>
            <p className="text-xs text-slate-400">
              時系列セグメンテーション (tshue) により相場環境を自動検出し背景色分け表示
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {displayData && (
            <div className="text-xs font-mono text-slate-400">
              {displayData.ticker} / {displayData.interval} /{" "}
              {displayData.period} ({displayData.candles.length.toLocaleString()}{" "}
              bars)
            </div>
          )}
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500/50 hover:bg-slate-800 hover:text-sky-300"
          >
            <HelpCircle className="h-4 w-4 text-sky-400" />
            <span>使い方</span>
          </button>
        </div>
      </header>

      {/* コントロールバー */}
      <ControlBar
        ticker={ticker}
        displayedTicker={displayData?.ticker}
        timeframeId={timeframeId}
        featureSet={featureSet}
        loading={loading}
        onTickerChange={setTicker}
        onTimeframeChange={setTimeframeId}
        onFeatureSetChange={setFeatureSet}
        onAnalyze={runAnalysis}
      />

      {/* エラーアラートバナー */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* 警告バナー */}
      {displayData && displayData.warnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="space-y-0.5">
            {displayData.warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* 初回ローディング（データ未取得時のみ独立表示） */}
      {loading && !displayData && (
        <div className="flex min-h-[420px] items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 text-sm text-sky-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>相場レジームを解析中...</span>
        </div>
      )}

      {/* 解析結果ダッシュボード（再解析中も領域を維持してオーバーレイ表示し画面の跳ねを防止） */}
      {displayData && (
        <div className="relative flex flex-col gap-4">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-slate-950/60 backdrop-blur-[2px]">
              <div className="flex items-center gap-2.5 rounded-lg border border-sky-500/40 bg-slate-900/95 px-4 py-2.5 text-sm font-medium text-sky-300 shadow-xl">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>相場レジームを解析中...</span>
              </div>
            </div>
          )}

          <CurrentRegimeCard
            ticker={displayData.ticker}
            interval={displayData.interval}
            currentState={displayData.current_state}
            currentSegment={currentSegment}
            summary={currentSummary}
            allSummaries={displayData.summaries}
            labels={customLabels}
            totalStates={displayData.summaries.length}
          />

          <RegimeChart
            ticker={displayData.ticker}
            interval={displayData.interval}
            candles={displayData.candles}
            segments={displayData.segments}
            summaries={displayData.summaries}
            labels={customLabels}
          />

          <RegimeSummaryTable
            summaries={displayData.summaries}
            currentState={displayData.current_state}
            labels={customLabels}
            hasMerged={Object.keys(mergeMap).length > 0}
            onLabelChange={handleLabelChange}
            onMergeStates={handleMergeStates}
            onResetMerge={handleResetMerge}
          />
        </div>
      )}

      {/* フッター: データ出典・遅延注記・更新時刻・免責表示 */}
      <footer className="mt-2 flex flex-col gap-1 border-t border-slate-800/80 pt-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            データ出典: Yahoo Finance (yfinance) ※最大15〜20分程度の遅延がある場合があります
          </span>
          {lastUpdatedAt && (
            <span className="font-mono text-slate-400">
              最終取得: {lastUpdatedAt}
            </span>
          )}
        </div>
        <span>
          ※ 本ツールは統計的セグメンテーションによる可視化であり、投資助言・売買推奨ではありません。
        </span>
      </footer>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </main>
  );
}
