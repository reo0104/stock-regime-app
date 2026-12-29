import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_health(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_analyze_toyota_daily_5y(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={
            "ticker": "7203.T",
            "period": "5y",
            "interval": "1d",
            "feature_set": "standard",
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["ticker"] == "7203.T"
    assert data["period"] == "5y"
    assert data["interval"] == "1d"
    assert data["feature_set"] == "standard"
    assert isinstance(data["warnings"], list)

    assert len(data["candles"]) >= 50
    assert len(data["segments"]) >= 2
    assert len(data["summaries"]) >= 2

    # 状態が2つ以上に分かれていること
    unique_states = {c["state"] for c in data["candles"]}
    assert len(unique_states) >= 2
    assert data["current_state"] == data["candles"][-1]["state"]

    # 日足の time は YYYY-MM-DD 文字列
    assert isinstance(data["candles"][0]["time"], str)
    assert len(data["candles"][0]["time"]) == 10

    # セグメント本数合計が candles 数と一致
    assert sum(seg["bars"] for seg in data["segments"]) == len(data["candles"])
    assert sum(s["total_bars"] for s in data["summaries"]) == len(data["candles"])


def test_analyze_trend_feature_set(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={
            "ticker": "7203.T",
            "period": "3y",
            "interval": "1d",
            "feature_set": "trend",
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["feature_set"] == "trend"
    assert len(data["candles"]) >= 50
    assert len(data["summaries"]) >= 2


def test_analyze_invalid_ticker_returns_400(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={
            "ticker": "INVALID_TICKER_9999",
            "period": "5y",
            "interval": "1d",
            "feature_set": "standard",
        },
    )
    assert res.status_code == 400
    body = res.json()
    assert "detail" in body
    assert ".T" in body["detail"]


def test_analyze_bare_japanese_ticker_auto_completes_dot_t(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={
            "ticker": "7203",
            "period": "5y",
            "interval": "1d",
            "feature_set": "standard",
        },
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["ticker"] == "7203.T"
    assert len(data["candles"]) >= 50
    assert len(data["summaries"]) >= 2


def test_analyze_hourly_invalid_period_returns_422(client: TestClient):
    res = client.post(
        "/api/analyze",
        json={
            "ticker": "7203.T",
            "period": "5y",
            "interval": "1h",
            "feature_set": "standard",
        },
    )
    assert res.status_code == 422
