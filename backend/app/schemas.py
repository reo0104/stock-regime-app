from typing import List, Literal, Optional, Union
from pydantic import BaseModel, Field, model_validator

PeriodType = Literal["6mo", "1y", "3y", "5y", "10y"]
IntervalType = Literal["1d", "1h"]
FeatureSetType = Literal["standard", "trend"]
TimeValue = Union[str, int]
MAX_BATCH_TICKERS = 10


class AnalyzeRequest(BaseModel):
    ticker: str = Field(..., min_length=1, max_length=32, description="ティッカーシンボル (例: 7203.T, NVDA, ^N225)")
    period: PeriodType = Field(default="5y", description="取得期間")
    interval: IntervalType = Field(default="1d", description="足種")
    feature_set: FeatureSetType = Field(default="standard", description="特徴量セット")

    @model_validator(mode="after")
    def validate_interval_period(self) -> "AnalyzeRequest":
        self.ticker = self.ticker.strip()
        if not self.ticker:
            raise ValueError("銘柄コードを入力してください。")
        if self.interval == "1h" and self.period not in ("6mo", "1y"):
            raise ValueError("1時間足（1h）の場合は期間を 6mo または 1y に指定してください。")
        return self


class CandlePoint(BaseModel):
    time: TimeValue
    open: float
    high: float
    low: float
    close: float
    volume: int
    state: int


class SegmentInfo(BaseModel):
    start_time: TimeValue
    end_time: TimeValue
    state: int
    bars: int


class StateSummary(BaseModel):
    state: int
    occurrences: int
    total_bars: int
    avg_return_pct: float
    volatility_pct: float
    win_rate_pct: float
    recent_periods: List[str]


class AnalyzeResponse(BaseModel):
    ticker: str
    period: PeriodType
    interval: IntervalType
    feature_set: FeatureSetType
    warnings: List[str]
    candles: List[CandlePoint]
    segments: List[SegmentInfo]
    current_state: int
    summaries: List[StateSummary]


class BatchAnalyzeRequest(BaseModel):
    tickers: List[str] = Field(..., min_length=1, description="銘柄コードリスト（最大10銘柄）")
    period: PeriodType = Field(default="5y", description="取得期間")
    interval: IntervalType = Field(default="1d", description="足種")
    feature_set: FeatureSetType = Field(default="standard", description="特徴量セット")

    @model_validator(mode="after")
    def validate_batch(self) -> "BatchAnalyzeRequest":
        cleaned = [t.strip() for t in self.tickers if t and t.strip()]
        if not cleaned:
            raise ValueError("銘柄コードを1つ以上入力してください。")
        if len(cleaned) > MAX_BATCH_TICKERS:
            raise ValueError(
                f"一度に解析できる銘柄は最大{MAX_BATCH_TICKERS}銘柄までです（現在 {len(cleaned)} 銘柄）。"
            )
        if self.interval == "1h" and self.period not in ("6mo", "1y"):
            raise ValueError("1時間足（1h）の場合は期間を 6mo または 1y に指定してください。")
        self.tickers = cleaned
        return self


class BatchTickerResult(BaseModel):
    ticker: str
    status: Literal["ok", "error"]
    error: Optional[str] = None
    total_bars: Optional[int] = None
    total_states: Optional[int] = None
    current_state: Optional[int] = None
    current_segment_start: Optional[TimeValue] = None
    current_segment_bars: Optional[int] = None
    avg_return_pct: Optional[float] = None
    volatility_pct: Optional[float] = None
    weighted_volatility_pct: Optional[float] = None
    win_rate_pct: Optional[float] = None
    appearance_ratio_pct: Optional[float] = None
    warnings: List[str] = Field(default_factory=list)


class BatchAnalyzeResponse(BaseModel):
    period: PeriodType
    interval: IntervalType
    feature_set: FeatureSetType
    results: List[BatchTickerResult]
