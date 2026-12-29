import os
from typing import List


def get_allowed_origins() -> List[str]:
    """環境変数 ALLOWED_ORIGINS（カンマ区切り、デフォルト '*'）をパースして返す。"""
    raw = os.getenv("ALLOWED_ORIGINS", "*").strip()
    if not raw or raw == "*":
        return ["*"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


MIN_REQUIRED_BARS = 50
WARN_THRESHOLD_BARS = 300
VOLATILITY_WINDOW = 14
VOLUME_MA_WINDOW = 20
TREND_MA_WINDOW = 25
RECENT_PERIODS_LIMIT = 5
WARMUP_SAMPLES = 500
WARMUP_FEATURES = 3
