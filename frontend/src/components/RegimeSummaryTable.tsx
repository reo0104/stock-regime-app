"use client";

import React, { useState } from "react";
import { GitMerge, RotateCcw, Table2 } from "lucide-react";
import type { StateSummary } from "@/types/analysis";
import { describeStateRegime, getRegimeColor } from "@/lib/regime";

interface RegimeSummaryTableProps {
  summaries: StateSummary[];
  currentState: number;
  labels: Record<number, string>;
  hasMerged: boolean;
  onLabelChange: (stateId: number, label: string) => void;
  onMergeStates: (targetState: number, sourceState: number) => void;
  onResetMerge: () => void;
}

export function RegimeSummaryTable({
  summaries,
  currentState,
  labels,
  hasMerged,
  onLabelChange,
  onMergeStates,
  onResetMerge,
}: RegimeSummaryTableProps) {
  const [selectedStates, setSelectedStates] = useState<number[]>([]);

  const toggleSelect = (stateId: number) => {
    setSelectedStates((prev) => {
      if (prev.includes(stateId)) {
        return prev.filter((id) => id !== stateId);
      }
      if (prev.length >= 2) {
        return [prev[1], stateId];
      }
      return [...prev, stateId];
    });
  };

  const handleMerge = () => {
    if (selectedStates.length !== 2) return;
    const [target, source] = [...selectedStates].sort((a, b) => a - b);
    onMergeStates(target, source);
    setSelectedStates([]);
  };

  const handleReset = () => {
    setSelectedStates([]);
    onResetMerge();
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Table2 className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            状態別統計サマリー
          </h2>
          <span className="text-xs text-slate-400">
            （ラベル編集・2状態選択で統合が可能）
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={selectedStates.length !== 2}
            onClick={handleMerge}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800/60 disabled:text-slate-500"
          >
            <GitMerge className="h-3.5 w-3.5" />
            選択した2状態を統合（マージ）
            {selectedStates.length === 2
              ? ` [State ${Math.min(...selectedStates)} ← ${Math.max(
                  ...selectedStates
                )}]`
              : ` (${selectedStates.length}/2)`}
          </button>

          {hasMerged && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700 hover:text-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              統合をリセット
            </button>
          )}
        </div>
      </div>

      {/* モバイル向け横スクロール案内 */}
      <div className="mb-2 flex items-center justify-end text-[11px] text-sky-300/80 md:hidden">
        <span>← 左右にスクロールして全項目を表示 →</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-800/70">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead className="bg-slate-950/60">
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="w-10 px-2 py-2.5 text-center">選択</th>
              <th className="sticky left-0 z-10 bg-slate-950/95 px-3 py-2.5">
                状態・自動傾向
              </th>
              <th className="px-3 py-2.5">カスタムラベル（編集可）</th>
              <th className="px-3 py-2.5 text-right">出現回数</th>
              <th className="px-3 py-2.5 text-right">合計本数</th>
              <th className="px-3 py-2.5 text-right">平均リターン</th>
              <th className="px-3 py-2.5 text-right">ボラティリティ</th>
              <th className="px-3 py-2.5 text-right">勝率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {summaries.map((item) => {
              const color = getRegimeColor(item.state);
              const isSelected = selectedStates.includes(item.state);
              const isCurrent = item.state === currentState;
              const autoDesc = describeStateRegime(item, summaries);

              return (
                <tr
                  key={item.state}
                  className={`transition ${
                    isSelected ? "bg-sky-500/10" : "hover:bg-slate-800/40"
                  }`}
                >
                  <td className="px-2 py-2.5 text-center">
                    <input
                      type="checkbox"
                      aria-label={`State ${item.state} を統合対象に選択`}
                      checked={isSelected}
                      onChange={() => toggleSelect(item.state)}
                      className="h-4 w-4 cursor-pointer rounded border-slate-600 bg-slate-900 accent-sky-500"
                    />
                  </td>
                  <td className="sticky left-0 z-10 bg-slate-900/95 px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                        State {item.state}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {autoDesc}
                      </span>
                      {isCurrent && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          現在
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      aria-label={`State ${item.state} のラベル`}
                      value={labels[item.state] ?? ""}
                      onChange={(e) =>
                        onLabelChange(item.state, e.target.value)
                      }
                      placeholder={`例: ${autoDesc}`}
                      className="w-full max-w-[240px] rounded-md border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                    {item.occurrences}回
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                    {item.total_bars.toLocaleString()}本
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono font-semibold ${
                      item.avg_return_pct >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {item.avg_return_pct >= 0 ? "+" : ""}
                    {item.avg_return_pct.toFixed(3)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-amber-300">
                    {item.volatility_pct.toFixed(3)}%
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-sky-300">
                    {item.win_rate_pct.toFixed(1)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
