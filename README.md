# 株価チャート相場レジーム自動色分けWebアプリ (`stock-regime-app`)

時系列セグメンテーションライブラリ **HUE (`tshue`)** を用い、株価の時系列データから相場環境（レジーム：静かなレンジ、上昇トレンド、高ボラティリティ局面など）を事前設定なしで自動分割し、ローソク足チャートの背景を状態ごとに色分け表示するWebアプリケーションです。

## 構成
- `backend/`: FastAPI (Python 3.11+) + `tshue` + `yfinance` + Docker（Google Cloud Run 想定）
- `frontend/`: Next.js (App Router, TypeScript, Tailwind CSS) + TradingView Lightweight Charts v5（Vercel 想定）
- 仕様詳細: [SPEC.md](./SPEC.md)

## ローカル起動手順

### 1. バックエンド (`/backend`)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  /  macOS・Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

テスト実行:
```bash
cd backend
pytest -v
```

### 2. フロントエンド (`/frontend`)
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

ブラウザで `http://localhost:3000` を開くと、デフォルト銘柄（`7203.T`, 日足5年, 標準）の相場レジーム解析が自動実行されます。

## デプロイ想定
- **Backend (Google Cloud Run)**: `backend/Dockerfile` を使用。環境変数 `PORT`（デフォルト `8080`）・`ALLOWED_ORIGINS`（フロントエンドのオリジンURL）を設定してください。
- **Frontend (Vercel)**: ルートディレクトリを `frontend` に設定し、環境変数 `NEXT_PUBLIC_API_URL` に Cloud Run の URL を設定してください。
