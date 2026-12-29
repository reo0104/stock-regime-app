"use client";

import React from "react";
import { Activity, Clock } from "lucide-react";
import type { StateSummary } from "@/types/analysis";
import { getRegimeColor, getStateDisplayName } from "@/lib/regime";

interface CurrentRegimeCardProps {
  ticker: string;
  currentState: number;
  summary?: StateSummary;
  labels: Record<number, string>;
  totalStates: number;
}

export function CurrentRegimeCard({
  ticker,
  currentState,
  summary,
  labels,
  totalStates,
}: CurrentRegimeCardProps) {
  const color = getRegimeColor(currentState);
  const displayName = getStateDisplayName(currentState, labels);
  const recentPeriods = summary?.recent_periods.slice(0, 3) ?? [];

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* 左側: 直近の地合いバッジ */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            <span>直近の相場レジーム ({ticker})</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
              検出状態数: {totalStates}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-sm font-bold"
              style={{
                backgroundColor: color.badgeBg,
                borderColor: color.badgeBorder,
                color: color.text,
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: color.dot }}
              />
              {displayName}
            </span>
            {summary && (
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span>
                  平均リターン:{" "}
                  <strong
                    className={
                      summary.avg_return_pct >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }
                  >
                    {summary.avg_return_pct >= 0 ? "+" : ""}
                    {summary.avg_return_pct.toFixed(3)}%
                  </strong>
                </span>
                <span>
                  ボラティリティ:{" "}
                  <strong className="text-amber-300">
                    {summary.volatility_pct.toFixed(3)}%
                  </strong>
                </span>
                <span>
                  勝率:{" "}
                  <strong className="text-sky-300">
                    {summary.win_rate_pct.toFixed(1)}%
                  </strong>
                </span>
                <span>
                  出現:{" "}
                  <strong className="text-slate-100">
                    {summary.occurrences}回 ({summary.total_bars}本)
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 右側: 過去の同一状態出現期間（最大3件） */}
        <div className="border-t border-slate-800 pt-3 md:border-l md:border-t-0 md:pl-5 md:pt-0">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>この状態の直近出現期間（最大3件）</span>
          </div>
          {recentPeriods.length > 0 ? (
            <ul className="space-y-1 text-xs font-mono text-slate-300">
              {recentPeriods.map((period, idx) => (
                <li key={`${period}-${idx}`} className="flex items-center gap-2">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: color.dot }}
                  />
                  <span>{period}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">期間データなし</p>
          )}
        </div>
      </div>
    </div>
  );
}
