import type {
  AnalyzeResponse,
  CandlePoint,
  IntervalType,
  SegmentInfo,
  StateSummary,
  TimeValue,
} from "@/types/analysis";

export interface RegimeColor {
  bg: string; // チャート背景帯用の半透明RGBA
  volume: string; // 出来高ヒストグラム用
  badgeBg: string; // バッジ背景
  badgeBorder: string; // バッジ枠線
  dot: string; // ソリッドアクセント色
  text: string; // テキスト色
}

/** 最低10色の固定カラーパレット（循環利用） */
export const REGIME_PALETTE: RegimeColor[] = [
  {
    bg: "rgba(56, 189, 248, 0.14)",
    volume: "rgba(56, 189, 248, 0.45)",
    badgeBg: "rgba(56, 189, 248, 0.18)",
    badgeBorder: "rgba(56, 189, 248, 0.5)",
    dot: "#38bdf8",
    text: "#7dd3fc",
  },
  {
    bg: "rgba(52, 211, 153, 0.14)",
    volume: "rgba(52, 211, 153, 0.45)",
    badgeBg: "rgba(52, 211, 153, 0.18)",
    badgeBorder: "rgba(52, 211, 153, 0.5)",
    dot: "#34d399",
    text: "#6ee7b7",
  },
  {
    bg: "rgba(251, 146, 60, 0.15)",
    volume: "rgba(251, 146, 60, 0.45)",
    badgeBg: "rgba(251, 146, 60, 0.18)",
    badgeBorder: "rgba(251, 146, 60, 0.5)",
    dot: "#fb923c",
    text: "#fdba74",
  },
  {
    bg: "rgba(192, 132, 252, 0.15)",
    volume: "rgba(192, 132, 252, 0.45)",
    badgeBg: "rgba(192, 132, 252, 0.18)",
    badgeBorder: "rgba(192, 132, 252, 0.5)",
    dot: "#c084fc",
    text: "#d8b4fe",
  },
  {
    bg: "rgba(244, 114, 182, 0.15)",
    volume: "rgba(244, 114, 182, 0.45)",
    badgeBg: "rgba(244, 114, 182, 0.18)",
    badgeBorder: "rgba(244, 114, 182, 0.5)",
    dot: "#f472b6",
    text: "#f9a8d4",
  },
  {
    bg: "rgba(250, 204, 21, 0.14)",
    volume: "rgba(250, 204, 21, 0.45)",
    badgeBg: "rgba(250, 204, 21, 0.18)",
    badgeBorder: "rgba(250, 204, 21, 0.5)",
    dot: "#facc15",
    text: "#fde047",
  },
  {
    bg: "rgba(248, 113, 113, 0.15)",
    volume: "rgba(248, 113, 113, 0.45)",
    badgeBg: "rgba(248, 113, 113, 0.18)",
    badgeBorder: "rgba(248, 113, 113, 0.5)",
    dot: "#f87171",
    text: "#fca5a5",
  },
  {
    bg: "rgba(45, 212, 191, 0.14)",
    volume: "rgba(45, 212, 191, 0.45)",
    badgeBg: "rgba(45, 212, 191, 0.18)",
    badgeBorder: "rgba(45, 212, 191, 0.5)",
    dot: "#2dd4bf",
    text: "#5eead4",
  },
  {
    bg: "rgba(129, 140, 248, 0.15)",
    volume: "rgba(129, 140, 248, 0.45)",
    badgeBg: "rgba(129, 140, 248, 0.18)",
    badgeBorder: "rgba(129, 140, 248, 0.5)",
    dot: "#818cf8",
    text: "#a5b4fc",
  },
  {
    bg: "rgba(163, 230, 53, 0.14)",
    volume: "rgba(163, 230, 53, 0.45)",
    badgeBg: "rgba(163, 230, 53, 0.18)",
    badgeBorder: "rgba(163, 230, 53, 0.5)",
    dot: "#a3e635",
    text: "#bef264",
  },
];

const JP_BARE_TICKER_RE = /^[0-9][0-9A-Za-z]{3}$/;

/** 日本株の素コード（例: 7203, 3549, 619A）に自動で .T を補完する */
export function normalizeTickerInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  if (JP_BARE_TICKER_RE.test(cleaned)) {
    return `${cleaned}.T`;
  }
  return cleaned;
}

/** カンマ・空白・改行区切りの複数銘柄入力をパースし、.T補完と重複除去を行う（入力順維持） */
export function parseTickerList(input: string): string[] {
  const tokens = input
    .split(/[\s,、，\n\r]+/)
    .map((t) => normalizeTickerInput(t))
    .filter(Boolean);
  return Array.from(new Set(tokens));
}

export function describeBatchRegime(
  avgReturnPct: number,
  volatilityPct: number,
  weightedVolPct: number,
  totalStates: number
): { label: string; trendRank: number } {
  let trendLabel = "横ばい";
  let trendRank = 2;
  if (avgReturnPct >= 0.08) {
    trendLabel = "上昇傾向";
    trendRank = 0;
  } else if (avgReturnPct > 0.02) {
    trendLabel = "緩やか上昇";
    trendRank = 1;
  } else if (avgReturnPct <= -0.05) {
    trendLabel = "下落傾向";
    trendRank = 4;
  } else if (avgReturnPct < -0.02) {
    trendLabel = "弱含み";
    trendRank = 3;
  }

  if (totalStates <= 1 || weightedVolPct <= 0) {
    return { label: trendLabel, trendRank };
  }

  if (volatilityPct >= weightedVolPct * 1.12) {
    return { label: `${trendLabel}・高ボラ`, trendRank };
  }
  if (volatilityPct <= weightedVolPct * 0.88) {
    return { label: `${trendLabel}・低ボラ`, trendRank };
  }
  return { label: trendLabel, trendRank };
}

export function getRegimeColor(stateId: number): RegimeColor {
  const index =
    ((stateId % REGIME_PALETTE.length) + REGIME_PALETTE.length) %
    REGIME_PALETTE.length;
  return REGIME_PALETTE[index];
}

export function getStateDisplayName(
  stateId: number,
  labels: Record<number, string>
): string {
  const custom = labels[stateId]?.trim();
  if (custom) {
    return `${custom} (State ${stateId})`;
  }
  return `State ${stateId}`;
}

/**
 * 平均リターンと相対ボラティリティから状態の傾向を一言で自動要約する。
 */
export function describeStateRegime(
  summary: StateSummary,
  allSummaries: StateSummary[]
): string {
  let trendLabel = "横ばい";
  if (summary.avg_return_pct >= 0.08) {
    trendLabel = "上昇傾向";
  } else if (summary.avg_return_pct <= -0.05) {
    trendLabel = "下落傾向";
  } else if (summary.avg_return_pct > 0.02) {
    trendLabel = "緩やか上昇";
  } else if (summary.avg_return_pct < -0.02) {
    trendLabel = "弱含み";
  }

  if (allSummaries.length <= 1) {
    return trendLabel;
  }

  const totalBars = allSummaries.reduce((acc, s) => acc + s.total_bars, 0);
  const weightedVol =
    totalBars > 0
      ? allSummaries.reduce((acc, s) => acc + s.volatility_pct * s.total_bars, 0) /
        totalBars
      : summary.volatility_pct;

  if (weightedVol > 0) {
    if (summary.volatility_pct >= weightedVol * 1.12) {
      return `${trendLabel}・高ボラ`;
    }
    if (summary.volatility_pct <= weightedVol * 0.88) {
      return `${trendLabel}・低ボラ`;
    }
  }
  return trendLabel;
}

/**
 * 1h 足は JST (UTC+9) 表記でフォーマットする。
 */
export function formatTimeValue(
  time: TimeValue,
  interval: IntervalType
): string {
  if (interval === "1d" || typeof time === "string") {
    return String(time);
  }
  const jstMs = (Number(time) + 9 * 3600) * 1000;
  const d = new Date(jstMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min} JST`;
}

export function formatJstTimestamp(date: Date): string {
  const jst = new Date(date.getTime() + 9 * 3600 * 1000);
  const yyyy = jst.getUTCFullYear();
  const mm = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jst.getUTCDate()).padStart(2, "0");
  const hh = String(jst.getUTCHours()).padStart(2, "0");
  const min = String(jst.getUTCMinutes()).padStart(2, "0");
  const sec = String(jst.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}/${mm}/${dd} ${hh}:${min}:${sec} JST`;
}

/**
 * 状態マージマップを適用し、candles / segments / summaries / current_state をクライアント側で再集計する。
 */
export function applyStateMergeMap(
  raw: AnalyzeResponse,
  mergeMap: Record<number, number>
): AnalyzeResponse {
  const resolveState = (s: number): number => {
    let curr = s;
    const visited = new Set<number>();
    while (curr in mergeMap && !visited.has(curr)) {
      visited.add(curr);
      curr = mergeMap[curr];
    }
    return curr;
  };

  if (Object.keys(mergeMap).length === 0) {
    return raw;
  }

  const candles: CandlePoint[] = raw.candles.map((c) => ({
    ...c,
    state: resolveState(c.state),
  }));

  const segments: SegmentInfo[] = [];
  if (candles.length > 0) {
    let startIdx = 0;
    for (let i = 1; i < candles.length; i++) {
      if (candles[i].state !== candles[startIdx].state) {
        segments.push({
          start_time: candles[startIdx].time,
          end_time: candles[i - 1].time,
          state: candles[startIdx].state,
          bars: i - startIdx,
        });
        startIdx = i;
      }
    }
    segments.push({
      start_time: candles[startIdx].time,
      end_time: candles[candles.length - 1].time,
      state: candles[startIdx].state,
      bars: candles.length - startIdx,
    });
  }

  const uniqueStates = Array.from(new Set(candles.map((c) => c.state))).sort(
    (a, b) => a - b
  );

  const barReturns: number[] = candles.map((c, idx) => {
    if (idx === 0) {
      return c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
    }
    const prev = candles[idx - 1].close;
    return prev > 0 ? ((c.close - prev) / prev) * 100 : 0;
  });

  const summaries: StateSummary[] = uniqueStates.map((stateId) => {
    const rets: number[] = [];
    for (let i = 0; i < candles.length; i++) {
      if (candles[i].state === stateId) {
        rets.push(barReturns[i]);
      }
    }

    const totalBars = rets.length;
    const avg =
      totalBars > 0 ? rets.reduce((acc, v) => acc + v, 0) / totalBars : 0;
    const variance =
      totalBars > 1
        ? rets.reduce((acc, v) => acc + (v - avg) ** 2, 0) / (totalBars - 1)
        : 0;
    const vol = Math.sqrt(variance);
    const wins = rets.filter((v) => v > 0).length;
    const winRate = totalBars > 0 ? (wins / totalBars) * 100 : 0;

    const stateSegments = segments.filter((seg) => seg.state === stateId);
    const recentPeriods = stateSegments
      .slice(-5)
      .reverse()
      .map(
        (seg) =>
          `${formatTimeValue(seg.start_time, raw.interval)} ~ ${formatTimeValue(
            seg.end_time,
            raw.interval
          )}`
      );

    return {
      state: stateId,
      occurrences: stateSegments.length,
      total_bars: totalBars,
      avg_return_pct: Number(avg.toFixed(3)),
      volatility_pct: Number(vol.toFixed(3)),
      win_rate_pct: Number(winRate.toFixed(1)),
      recent_periods: recentPeriods,
    };
  });

  return {
    ...raw,
    candles,
    segments,
    current_state:
      candles.length > 0 ? candles[candles.length - 1].state : raw.current_state,
    summaries,
  };
}
