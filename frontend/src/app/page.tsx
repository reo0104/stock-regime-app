"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  HelpCircle,
  LineChart,
  ListChecks,
  Loader2,
} from "lucide-react";
import { BatchRegimePanel } from "@/components/BatchRegimePanel";
import { ControlBar, TIMEFRAME_PRESETS } from "@/components/ControlBar";
import { CurrentRegimeCard } from "@/components/CurrentRegimeCard";
import { HelpModal } from "@/components/HelpModal";
import { RegimeChart } from "@/components/RegimeChart";
import { RegimeSummaryTable } from "@/components/RegimeSummaryTable";
import { analyzeStock, analyzeStocksBatch } from "@/lib/api";
import {
  applyStateMergeMap,
  formatJstTimestamp,
  normalizeTickerInput,
  parseTickerList,
} from "@/lib/regime";
import type {
  AnalyzeResponse,
  BatchAnalyzeResponse,
  FeatureSetType,
} from "@/types/analysis";

type AppMode = "single" | "batch";

function resolveTimeframeIdFromParams(
  periodParam: string | null,
  intervalParam: string | null
): string {
  const period = periodParam?.toLowerCase() ?? "";
  const interval = intervalParam?.toLowerCase() ?? "";
  if (interval === "1h" || period === "6mo") return "1h-6mo";
  if (period === "10y") return "1d-10y";
  if (period === "3y") return "1d-3y";
  return "1d-5y";
}

function DashboardContent() {
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<AppMode>("single");

  // 共通パラメータ（単銘柄・一括で共有）
  const [timeframeId, setTimeframeId] = useState<string>("1d-5y");
  const [featureSet, setFeatureSet] = useState<FeatureSetType>("standard");

  // 単銘柄モード state
  const [ticker, setTicker] = useState<string>("7203.T");
  const [rawData, setRawData] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [customLabels, setCustomLabels] = useState<Record<number, string>>({});
  const [mergeMap, setMergeMap] = useState<Record<number, number>>({});

  // 一括確認モード state
  const [batchInput, setBatchInput] = useState<string>("3549, 2685, 7729");
  const [batchData, setBatchData] = useState<BatchAnalyzeResponse | null>(null);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  // 共通 UI state
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  const singleAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const runSingleAnalysis = useCallback(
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

      if (targetTicker !== rawInput) {
        setTicker(targetTicker);
      }

      const tf =
        TIMEFRAME_PRESETS.find((t) => t.id === targetTfId) ??
        TIMEFRAME_PRESETS[0];

      singleAbortRef.current?.abort();
      const controller = new AbortController();
      singleAbortRef.current = controller;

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

  const runBatchAnalysis = useCallback(
    async (override?: {
      symbolsInput?: string;
      timeframeId?: string;
      featureSet?: FeatureSetType;
    }) => {
      const targetInput = override?.symbolsInput ?? batchInput;
      const tickers = parseTickerList(targetInput);
      const targetTfId = override?.timeframeId ?? timeframeId;
      const targetFeature = override?.featureSet ?? featureSet;

      if (tickers.length === 0) {
        setBatchError("銘柄コードを1つ以上入力してください。");
        setBatchData(null);
        return;
      }
      if (tickers.length > 10) {
        setBatchError(
          `一度に解析できる上限（10銘柄）を超えています（現在 ${tickers.length}銘柄）。`
        );
        return;
      }

      const tf =
        TIMEFRAME_PRESETS.find((t) => t.id === targetTfId) ??
        TIMEFRAME_PRESETS[0];

      batchAbortRef.current?.abort();
      const controller = new AbortController();
      batchAbortRef.current = controller;

      setBatchLoading(true);
      setBatchError(null);

      try {
        const result = await analyzeStocksBatch(
          {
            tickers,
            period: tf.period,
            interval: tf.interval,
            feature_set: targetFeature,
          },
          controller.signal
        );
        setBatchData(result);
        setLastUpdatedAt(formatJstTimestamp(new Date()));
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setBatchData(null);
        setLastUpdatedAt(null);
        setBatchError(
          err instanceof Error
            ? err.message
            : "一括解析リクエストに失敗しました。"
        );
      } finally {
        setBatchLoading(false);
      }
    },
    [batchInput, timeframeId, featureSet]
  );

  // 初回マウント時: URLパラメータを解釈して自動解析
  useEffect(() => {
    const modeParam = searchParams.get("mode")?.toLowerCase();
    const symbolsParam = searchParams.get("symbols");
    const tickerParam = searchParams.get("ticker");
    const periodParam = searchParams.get("period");
    const intervalParam = searchParams.get("interval");
    const featuresParam =
      searchParams.get("features") ?? searchParams.get("feature_set");

    const initTfId = resolveTimeframeIdFromParams(periodParam, intervalParam);
    const initFeature: FeatureSetType =
      featuresParam?.toLowerCase() === "trend" ? "trend" : "standard";

    setTimeframeId(initTfId);
    setFeatureSet(initFeature);

    if (modeParam === "batch" || Boolean(symbolsParam)) {
      const initSymbols = symbolsParam?.trim() || "3549, 2685, 7729";
      setMode("batch");
      setBatchInput(initSymbols);
      void runBatchAnalysis({
        symbolsInput: initSymbols,
        timeframeId: initTfId,
        featureSet: initFeature,
      });
    } else {
      const initTicker = tickerParam?.trim()
        ? normalizeTickerInput(tickerParam)
        : "7203.T";
      setMode("single");
      setTicker(initTicker);
      void runSingleAnalysis({
        ticker: initTicker,
        timeframeId: initTfId,
        featureSet: initFeature,
      });
    }

    return () => {
      singleAbortRef.current?.abort();
      batchAbortRef.current?.abort();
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

  const handleSelectBatchRow = (selectedTicker: string) => {
    setMode("single");
    setTicker(selectedTicker);
    void runSingleAnalysis({
      ticker: selectedTicker,
      timeframeId,
      featureSet,
    });
  };

  const handleSwitchMode = (nextMode: AppMode) => {
    setMode(nextMode);
    if (nextMode === "single" && !rawData && !loading) {
      void runSingleAnalysis();
    } else if (nextMode === "batch" && !batchData && !batchLoading) {
      void runBatchAnalysis();
    }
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
          {mode === "single" && displayData && (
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

      {/* モード切替タブ（単銘柄チャート / 一括確認） */}
      <div
        role="tablist"
        aria-label="表示モード切替"
        className="inline-flex w-full max-w-md rounded-xl border border-slate-800 bg-slate-900/90 p-1 shadow"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "single"}
          onClick={() => handleSwitchMode("single")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === "single"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <LineChart className="h-4 w-4" />
          単銘柄チャート
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "batch"}
          onClick={() => handleSwitchMode("batch")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
            mode === "batch"
              ? "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <ListChecks className="h-4 w-4" />
          一括確認
        </button>
      </div>

      {/* 単銘柄チャートモード */}
      {mode === "single" && (
        <>
          <ControlBar
            ticker={ticker}
            displayedTicker={displayData?.ticker}
            timeframeId={timeframeId}
            featureSet={featureSet}
            loading={loading}
            onTickerChange={setTicker}
            onTimeframeChange={setTimeframeId}
            onFeatureSetChange={setFeatureSet}
            onAnalyze={runSingleAnalysis}
          />

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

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

          {loading && !displayData && (
            <div className="flex min-h-[420px] items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 text-sm text-sky-300">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>相場レジームを解析中...</span>
            </div>
          )}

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
                onLabelChange={(stateId, label) =>
                  setCustomLabels((prev) => ({ ...prev, [stateId]: label }))
                }
                onMergeStates={(target, source) => {
                  if (target === source) return;
                  setMergeMap((prev) => ({ ...prev, [source]: target }));
                }}
                onResetMerge={() => setMergeMap({})}
              />
            </div>
          )}
        </>
      )}

      {/* 一括確認モード */}
      {mode === "batch" && (
        <BatchRegimePanel
          symbolsInput={batchInput}
          timeframeId={timeframeId}
          featureSet={featureSet}
          loading={batchLoading}
          error={batchError}
          data={batchData}
          onSymbolsInputChange={setBatchInput}
          onTimeframeChange={setTimeframeId}
          onFeatureSetChange={setFeatureSet}
          onRunBatch={runBatchAnalysis}
          onSelectTicker={handleSelectBatchRow}
        />
      )}

      {/* フッター: データ出典・遅延注記・更新時刻・免責表示（常時表示） */}
      <footer className="mt-auto flex flex-col gap-1 border-t border-slate-800/80 pt-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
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

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-7xl items-center justify-center px-4 text-sm text-sky-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          読み込み中...
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
