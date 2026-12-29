export type PeriodType = "6mo" | "1y" | "3y" | "5y" | "10y";
export type IntervalType = "1d" | "1h";
export type FeatureSetType = "standard" | "trend";
export type TimeValue = string | number;

export interface AnalyzeRequest {
  ticker: string;
  period: PeriodType;
  interval: IntervalType;
  feature_set: FeatureSetType;
}

export interface CandlePoint {
  time: TimeValue;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  state: number;
}

export interface SegmentInfo {
  start_time: TimeValue;
  end_time: TimeValue;
  state: number;
  bars: number;
}

export interface StateSummary {
  state: number;
  occurrences: number;
  total_bars: number;
  avg_return_pct: number;
  volatility_pct: number;
  win_rate_pct: number;
  recent_periods: string[];
}

export interface AnalyzeResponse {
  ticker: string;
  period: PeriodType;
  interval: IntervalType;
  feature_set: FeatureSetType;
  warnings: string[];
  candles: CandlePoint[];
  segments: SegmentInfo[];
  current_state: number;
  summaries: StateSummary[];
}

export interface BatchAnalyzeRequest {
  tickers: string[];
  period: PeriodType;
  interval: IntervalType;
  feature_set: FeatureSetType;
}

export interface BatchTickerResult {
  ticker: string;
  status: "ok" | "error";
  error?: string | null;
  total_bars?: number | null;
  total_states?: number | null;
  current_state?: number | null;
  current_segment_start?: TimeValue | null;
  current_segment_bars?: number | null;
  avg_return_pct?: number | null;
  volatility_pct?: number | null;
  weighted_volatility_pct?: number | null;
  win_rate_pct?: number | null;
  appearance_ratio_pct?: number | null;
  warnings: string[];
}

export interface BatchAnalyzeResponse {
  period: PeriodType;
  interval: IntervalType;
  feature_set: FeatureSetType;
  results: BatchTickerResult[];
}
