# 株価チャート相場レジーム自動色分けWebアプリ (`stock-regime-app`)

時系列セグメンテーションライブラリ **HUE (`tshue`)** を用い、株価の時系列データから相場環境（レジーム）を事前設定なしで自動分割し、ローソク足チャートの背景を状態ごとに色分け表示するWebアプリケーションです。

## 構成
- `backend/`: FastAPI + `tshue` + `yfinance` + Docker（Cloud Run想定）
- `frontend/`: Next.js (App Router, TypeScript, Tailwind CSS) + TradingView Lightweight Charts（Vercel想定）

詳細は [SPEC.md](./SPEC.md) を参照してください。
