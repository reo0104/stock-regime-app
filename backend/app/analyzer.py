from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import re
from typing import List, Tuple

import numpy as np
import pandas as pd
import tshue
import yfinance as yf
from tshue import _code as tshue_code
from tshue import _features as tshue_features
from tshue._segment import in_order as tshue_in_order
from tshue._segment import nearest as tshue_nearest

from app.config import (
    MIN_REQUIRED_BARS,
    RECENT_PERIODS_LIMIT,
    TREND_MA_WINDOW,
    VOLATILITY_WINDOW,
    VOLUME_MA_WINDOW,
    WARN_THRESHOLD_BARS,
    WARMUP_FEATURES,
    WARMUP_SAMPLES,
)
from app.schemas import (
    AnalyzeResponse,
    BatchAnalyzeResponse,
    BatchTickerResult,
    CandlePoint,
    FeatureSetType,
    IntervalType,
    PeriodType,
    SegmentInfo,
    StateSummary,
    TimeValue,
)


JST = timezone(timedelta(hours=9))
# 日本株コード（4桁数字 または 2024年以降の数字始まり4文字英数字: 例 7203, 3549, 619A）
JP_BARE_TICKER_RE = re.compile(r"^[0-9][0-9A-Za-z]{3}$")


def normalize_ticker(raw_ticker: str) -> str:
    """日本株の素コード（例: 7203, 619A）に自動で .T を補完する。"""
    cleaned = raw_ticker.strip().upper()
    if JP_BARE_TICKER_RE.match(cleaned):
        return f"{cleaned}.T"
    return cleaned


class AnalysisError(Exception):
    """ユーザー入力やデータ取得に起因する400系エラー。"""


def warmup_tshue() -> None:
    """tshue の初回 Numba コンパイルを起動時に完了させる。"""
    rng = np.random.default_rng(42)
    dummy = rng.standard_normal((WARMUP_SAMPLES, WARMUP_FEATURES))
    tshue.segment(dummy)


def _flatten_ohlcv_columns(df: pd.DataFrame) -> pd.DataFrame:
    """yfinance が返す MultiIndex 列を単一階層にフラット化する。"""
    if isinstance(df.columns, pd.MultiIndex):
        # 通常は level 0 が Price (Open, High, Low, Close, Volume)
        level0 = [str(c) for c in df.columns.get_level_values(0)]
        required = {"Open", "High", "Low", "Close", "Volume"}
        if required.issubset(set(level0)):
            df = df.copy()
            df.columns = level0
        else:
            df = df.copy()
            df.columns = [str(c[-1]) for c in df.columns]
    else:
        df = df.copy()
        df.columns = [str(c) for c in df.columns]
    return df


def _fetch_ohlcv(ticker: str, period: PeriodType, interval: IntervalType) -> pd.DataFrame:
    """yfinance から OHLCV を取得し、異常行をクリーニングして返す。"""
    try:
        raw = yf.download(
            ticker,
            period=period,
            interval=interval,
            auto_adjust=True,
            progress=False,
            threads=False,
        )
    except Exception as exc:
        raise AnalysisError(f"銘柄 '{ticker}' のデータ取得に失敗しました: {exc}") from exc

    if raw is None or raw.empty:
        hint = (
            ""
            if ticker.upper().endswith(".T")
            else "（日本株の場合は 7203.T や 619A.T のように末尾に .T を付けてお試しください）"
        )
        raise AnalysisError(
            f"銘柄 '{ticker}' の株価データを取得できませんでした。銘柄コードが正しいか確認してください。{hint}"
        )

    df = _flatten_ohlcv_columns(raw)
    required_cols = ["Open", "High", "Low", "Close", "Volume"]
    missing_cols = [c for c in required_cols if c not in df.columns]
    if missing_cols:
        raise AnalysisError(
            f"銘柄 '{ticker}' のデータに必要な列 ({', '.join(missing_cols)}) が含まれていません。"
        )

    df = df[required_cols].copy()
    for col in required_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    # 欠損値と非正の価格を除去
    df = df.dropna(subset=required_cols)
    df = df[(df["Open"] > 0) & (df["High"] > 0) & (df["Low"] > 0) & (df["Close"] > 0)]

    # 出来高0の異常行を除去（ただし指数など大半が出来高0の銘柄は維持）
    nonzero_vol_df = df[df["Volume"] > 0]
    if len(nonzero_vol_df) >= MIN_REQUIRED_BARS:
        df = nonzero_vol_df

    # 時系列順にソートし重複タイムスタンプを除去
    df = df.sort_index()
    df = df[~df.index.duplicated(keep="last")]

    if len(df) < MIN_REQUIRED_BARS:
        raise AnalysisError(
            f"銘柄 '{ticker}' の有効なデータ件数が不足しています（取得件数: {len(df)}件、最低{MIN_REQUIRED_BARS}件必要）。期間や銘柄コードを変更してください。"
        )

    return df


def _build_features(df: pd.DataFrame, feature_set: FeatureSetType) -> Tuple[pd.DataFrame, np.ndarray, pd.Series]:
    """特徴量を作成し、NaN行を切り落とした DataFrame・標準化済み特徴量行列・日次/足別リターン(%)を返す。"""
    close = df["Close"].astype(float)
    volume = df["Volume"].astype(float).clip(lower=0.0)

    log_ret = np.log(close / close.shift(1))
    pct_ret = close.pct_change() * 100.0
    rolling_vol = log_ret.rolling(window=VOLATILITY_WINDOW).std()
    vol_ma = volume.rolling(window=VOLUME_MA_WINDOW).mean()
    rel_vol = np.log((volume + 1.0) / (vol_ma + 1.0))

    feat_dict = {
        "log_return": log_ret,
        "rolling_volatility": rolling_vol,
        "relative_volume": rel_vol,
    }

    if feature_set == "trend":
        ma25 = close.rolling(window=TREND_MA_WINDOW).mean()
        feat_dict["ma25_deviation"] = (close - ma25) / ma25

    feat_df = pd.DataFrame(feat_dict, index=df.index)
    valid_mask = feat_df.notna().all(axis=1) & np.isfinite(feat_df).all(axis=1) & pct_ret.notna()

    aligned_df = df.loc[valid_mask].copy()
    aligned_feat = feat_df.loc[valid_mask].to_numpy(dtype=np.float64)
    aligned_ret = pct_ret.loc[valid_mask].copy()

    if len(aligned_df) < MIN_REQUIRED_BARS:
        raise AnalysisError(
            f"特徴量計算後の有効なデータ件数が不足しています（{len(aligned_df)}件、最低{MIN_REQUIRED_BARS}件必要）。より長い期間を指定してください。"
        )

    # Z-score 標準化（標準偏差0の列は0埋め）
    means = np.mean(aligned_feat, axis=0)
    stds = np.std(aligned_feat, axis=0)
    standardized = np.zeros_like(aligned_feat, dtype=np.float64)
    for j in range(aligned_feat.shape[1]):
        if stds[j] > 1e-12:
            standardized[:, j] = (aligned_feat[:, j] - means[j]) / stds[j]
        else:
            standardized[:, j] = 0.0

    return aligned_df, standardized, aligned_ret


def _format_time(ts: pd.Timestamp, interval: IntervalType) -> TimeValue:
    if interval == "1d":
        return ts.strftime("%Y-%m-%d")
    # 1h の場合は UNIX タイムスタンプ（秒）
    if ts.tzinfo is None:
        return int(ts.replace(tzinfo=timezone.utc).timestamp())
    return int(ts.timestamp())


def _format_period_label(start: TimeValue, end: TimeValue, interval: IntervalType) -> str:
    if interval == "1d":
        return f"{start} ~ {end}"
    s_dt = datetime.fromtimestamp(int(start), tz=JST).strftime("%Y-%m-%d %H:%M")
    e_dt = datetime.fromtimestamp(int(end), tz=JST).strftime("%Y-%m-%d %H:%M")
    return f"{s_dt} ~ {e_dt} JST"


def _segment_with_hue(X: np.ndarray) -> List[int]:
    """
    HUE (tshue.segment) で時系列を自動セグメンテーションする。
    金融時系列は高周波ノイズによりデフォルトの MiniRocket 波形表現が1状態へ収束しやすいため、
    1状態になった場合のみ tshue 内部のフレーム統計＋MDLソルバを金融時系列向け感度で適用する。
    """
    seg_result = tshue.segment(X)
    labels = [int(v) for v in seg_result.labels]
    if len(set(labels)) >= 2:
        return labels

    Xs = tshue_features.standardise(X)
    n = len(Xs)
    hop = max(4, -(-n // 1000))
    m = n // hop
    if Xs.shape[1] == 0 or m < 12:
        return labels

    level = Xs[: m * hop].reshape(m, hop, -1)
    F = np.hstack([level.mean(1), np.log(level.std(1) + 1e-2)])
    f_std = F.std(0)
    F = (F - F.mean(0)) / np.where(f_std > 1e-9, f_std, 1.0)

    r = max(2, min(4, m // 10))
    D = tshue_features.distances(F)
    A = tshue_nearest(D, r)
    B = tshue_code.allowed(m, r)
    PA, PB = tshue_code._running(A), tshue_code._running(B)
    least = max(4, m // 30)
    init_lab = np.minimum(np.arange(m) // least, max(m // least, 1) - 1)

    for unit_scale in (0.30, 0.22, 0.15):
        frames, _ = tshue_code._settle(A, B, PA, PB, init_lab, least, float(np.sqrt(r)) * unit_scale)
        cuts = np.flatnonzero(np.diff(frames)) + 1
        states = tshue_in_order(frames[np.r_[0, cuts]])
        if len(set(int(s) for s in states)) >= 2:
            expanded = np.repeat(states, np.diff(np.r_[0, cuts * hop, n]))
            return [int(v) for v in expanded]

    return labels


def analyze_ticker(
    ticker: str,
    period: PeriodType,
    interval: IntervalType,
    feature_set: FeatureSetType,
) -> AnalyzeResponse:
    normalized_ticker = normalize_ticker(ticker)
    df = _fetch_ohlcv(normalized_ticker, period, interval)
    warnings: List[str] = []

    aligned_df, X, aligned_ret = _build_features(df, feature_set)

    if len(aligned_df) < WARN_THRESHOLD_BARS:
        warnings.append(
            f"データ点数が少ないため分割が不安定になる可能性があります（現在 {len(aligned_df)} 本 / 推奨 {WARN_THRESHOLD_BARS} 本以上。統計値は参考程度にご覧ください）"
        )

    labels = _segment_with_hue(X)

    # ローソク足データ構築（Lightweight Charts 向けに厳密昇順の time を保証）
    times: List[TimeValue] = [_format_time(ts, interval) for ts in aligned_df.index]
    candles: List[CandlePoint] = []
    for idx, ((_, row), time_val, state_id) in enumerate(zip(aligned_df.iterrows(), times, labels)):
        candles.append(
            CandlePoint(
                time=time_val,
                open=round(float(row["Open"]), 4),
                high=round(float(row["High"]), 4),
                low=round(float(row["Low"]), 4),
                close=round(float(row["Close"]), 4),
                volume=int(round(float(row["Volume"]))),
                state=state_id,
            )
        )

    # 連続セグメント構築
    segments: List[SegmentInfo] = []
    if candles:
        seg_start_idx = 0
        for i in range(1, len(candles)):
            if candles[i].state != candles[seg_start_idx].state:
                segments.append(
                    SegmentInfo(
                        start_time=candles[seg_start_idx].time,
                        end_time=candles[i - 1].time,
                        state=candles[seg_start_idx].state,
                        bars=i - seg_start_idx,
                    )
                )
                seg_start_idx = i
        segments.append(
            SegmentInfo(
                start_time=candles[seg_start_idx].time,
                end_time=candles[-1].time,
                state=candles[seg_start_idx].state,
                bars=len(candles) - seg_start_idx,
            )
        )

    # 状態別統計サマリー集計
    ret_values = aligned_ret.to_numpy(dtype=np.float64)
    labels_arr = np.asarray(labels, dtype=np.intp)
    unique_states = sorted(set(labels))

    summaries: List[StateSummary] = []
    for state_id in unique_states:
        state_mask = labels_arr == state_id
        state_rets = ret_values[state_mask]
        state_segments = [s for s in segments if s.state == state_id]

        avg_ret = float(np.mean(state_rets)) if len(state_rets) > 0 else 0.0
        vol = float(np.std(state_rets, ddof=1)) if len(state_rets) > 1 else 0.0
        win_rate = float(np.mean(state_rets > 0) * 100.0) if len(state_rets) > 0 else 0.0

        # 直近の出現区間を新しい順で最大 RECENT_PERIODS_LIMIT 件
        recent_periods = [
            _format_period_label(seg.start_time, seg.end_time, interval)
            for seg in reversed(state_segments[-RECENT_PERIODS_LIMIT:])
        ]

        summaries.append(
            StateSummary(
                state=state_id,
                occurrences=len(state_segments),
                total_bars=int(np.sum(state_mask)),
                avg_return_pct=round(avg_ret, 3),
                volatility_pct=round(vol, 3),
                win_rate_pct=round(win_rate, 1),
                recent_periods=recent_periods,
            )
        )

    return AnalyzeResponse(
        ticker=normalized_ticker,
        period=period,
        interval=interval,
        feature_set=feature_set,
        warnings=warnings,
        candles=candles,
        segments=segments,
        current_state=candles[-1].state,
        summaries=summaries,
    )


def _analyze_single_for_batch(
    normalized_ticker: str,
    period: PeriodType,
    interval: IntervalType,
    feature_set: FeatureSetType,
) -> BatchTickerResult:
    try:
        res = analyze_ticker(
            ticker=normalized_ticker,
            period=period,
            interval=interval,
            feature_set=feature_set,
        )
        current_seg = res.segments[-1]
        current_summary = next(
            (s for s in res.summaries if s.state == res.current_state),
            res.summaries[-1],
        )
        total_bars = len(res.candles)
        appearance_ratio = (
            round((current_summary.total_bars / total_bars) * 100.0, 1)
            if total_bars > 0
            else 0.0
        )
        weighted_vol = (
            round(
                sum(s.volatility_pct * s.total_bars for s in res.summaries) / total_bars,
                3,
            )
            if total_bars > 0
            else current_summary.volatility_pct
        )
        return BatchTickerResult(
            ticker=res.ticker,
            status="ok",
            total_bars=total_bars,
            total_states=len(res.summaries),
            current_state=res.current_state,
            current_segment_start=current_seg.start_time,
            current_segment_bars=current_seg.bars,
            avg_return_pct=current_summary.avg_return_pct,
            volatility_pct=current_summary.volatility_pct,
            weighted_volatility_pct=weighted_vol,
            win_rate_pct=current_summary.win_rate_pct,
            appearance_ratio_pct=appearance_ratio,
            warnings=res.warnings,
        )
    except AnalysisError as exc:
        return BatchTickerResult(
            ticker=normalized_ticker,
            status="error",
            error=str(exc),
        )
    except Exception as exc:  # pragma: no cover
        return BatchTickerResult(
            ticker=normalized_ticker,
            status="error",
            error=f"解析処理中にエラーが発生しました: {exc}",
        )


def analyze_tickers_batch(
    tickers: List[str],
    period: PeriodType,
    interval: IntervalType,
    feature_set: FeatureSetType,
) -> BatchAnalyzeResponse:
    """複数銘柄のレジームを一括解析する（入力順維持・重複除去・部分失敗許容）。"""
    normalized_unique: List[str] = list(
        dict.fromkeys(normalize_ticker(t) for t in tickers if t.strip())
    )

    if len(normalized_unique) <= 1:
        results = [
            _analyze_single_for_batch(t, period, interval, feature_set)
            for t in normalized_unique
        ]
    else:
        max_workers = min(4, len(normalized_unique))
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            results = list(
                executor.map(
                    lambda tk: _analyze_single_for_batch(
                        tk, period, interval, feature_set
                    ),
                    normalized_unique,
                )
            )

    return BatchAnalyzeResponse(
        period=period,
        interval=interval,
        feature_set=feature_set,
        results=results,
    )
