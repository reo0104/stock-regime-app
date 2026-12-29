import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.analyzer import (
    AnalysisError,
    analyze_ticker,
    analyze_tickers_batch,
    warmup_tshue,
)
from app.config import get_allowed_origins
from app.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """起動時に tshue の初回コンパイルを完了させるウォームアップ処理。"""
    logger.info("Running tshue warmup...")
    try:
        warmup_tshue()
        logger.info("tshue warmup completed.")
    except Exception as exc:  # pragma: no cover
        logger.warning("tshue warmup failed: %s", exc)
    yield


app = FastAPI(
    title="Stock Regime Analyzer API",
    description="HUE (tshue) を用いた株価相場レジーム自動分割API",
    version="1.0.0",
    lifespan=lifespan,
)

allowed_origins = get_allowed_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False if allowed_origins == ["*"] else True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    try:
        return analyze_ticker(
            ticker=request.ticker,
            period=request.period,
            interval=request.interval,
            feature_set=request.feature_set,
        )
    except AnalysisError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover
        logger.exception("Unexpected error while analyzing %s", request.ticker)
        raise HTTPException(
            status_code=500,
            detail=f"解析処理中に予期しないエラーが発生しました: {exc}",
        ) from exc


@app.post("/api/analyze/batch", response_model=BatchAnalyzeResponse)
def analyze_batch(request: BatchAnalyzeRequest) -> BatchAnalyzeResponse:
    return analyze_tickers_batch(
        tickers=request.tickers,
        period=request.period,
        interval=request.interval,
        feature_set=request.feature_set,
    )
