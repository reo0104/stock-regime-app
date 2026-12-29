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
import { applyStateMergeMap } from "@/lib/regime";
import type { AnalyzeResponse, FeatureSetType } from "@/types/analysis";

export default function HomePage() {
  const [ticker, setTicker] = useState<string>("7203.T");
  const [timeframeId, setTimeframeId] = useState<string>("1d-5y");
  const [featureSet, setFeatureSet] = useState<FeatureSetType>("standard");

  const [rawData, setRawData] = useState<AnalyzeResponse | null>(null);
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
      const targetTicker = (override?.ticker ?? ticker).trim();
      const targetTfId = override?.timeframeId ?? timeframeId;
      const targetFeature = override?.featureSet ?? featureSet;

      if (!targetTicker) {
        setError("銘柄コードを入力してください。");
        return;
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
        setCustomLabels({});
        setMergeMap({});
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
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
      <header className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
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

      {/* ローディング表示 */}
      {loading && (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 py-10 text-sm text-sky-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>相場レジームを解析中...</span>
        </div>
      )}

      {/* 解析結果ダッシュボード */}
      {displayData && !loading && (
        <>
          <CurrentRegimeCard
            ticker={displayData.ticker}
            currentState={displayData.current_state}
            summary={currentSummary}
            labels={customLabels}
            totalStates={displayData.summaries.length}
          />

          <RegimeChart
            ticker={displayData.ticker}
            interval={displayData.interval}
            candles={displayData.candles}
            segments={displayData.segments}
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
        </>
      )}
      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </main>
  );
}
