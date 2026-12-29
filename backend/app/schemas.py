from typing import List, Literal, Union
from pydantic import BaseModel, Field, model_validator

PeriodType = Literal["6mo", "1y", "3y", "5y", "10y"]
IntervalType = Literal["1d", "1h"]
FeatureSetType = Literal["standard", "trend"]
TimeValue = Union[str, int]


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
