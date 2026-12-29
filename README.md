# HUE 相場レジーム自動色分けチャート (`stock-regime-app`)

時系列セグメンテーションライブラリ **HUE (`tshue`)** を用い、株価の時系列データから相場環境（レジーム：静かなレンジ、上昇トレンド、高ボラティリティ局面など）を**事前設定（クラスタ数指定など）なしで自動分割**し、ローソク足チャートの背景を状態ごとに色分け表示する Web アプリケーションです。

- **本番アプリ (Vercel)**: https://stock-regime-app.vercel.app
- **バックエンド API (Google Cloud Run / `asia-northeast1`)**: https://stock-regime-api-384471056146.asia-northeast1.run.app
- **仕様書**: [SPEC.md](./SPEC.md)

---

## 主な機能

- **事前設定なしの相場レジーム自動分割**: `tshue` により株価の特徴量時系列を状態（`State 0, 1, 2...`）へ自動分割し、過去に似た相場環境が出現した区間を同じ色で可視化
- **インタラクティブなローソク足＋背景色分けチャート**:
  - TradingView Lightweight Charts v5 の `ISeriesPrimitive` カスタムプラグインで半透明の背景帯を描画し、**ズーム・パンに完全追従**
  - 下部に状態色の出来高ヒストグラムを表示
  - クロスヘア移動に連動し、左上にその時点の日時・OHLCV・状態ラベルをリアルタイム表示
- **柔軟な解析条件設定**:
  - プリセット銘柄（`7203.T (トヨタ)` / `^N225 (日経平均)` / `NVDA` / `9984.T (SBG)`）＋任意の Yahoo Finance ティッカー入力
  - 期間・足種切替（`日足 5年 [推奨]` / `日足 10年` / `日足 3年` / `1時間足 半年`）
  - 特徴量セット切替（`標準` / `トレンド重視`）
- **直近レジームカード**: 現在のローソク足が属する状態と、過去に同じ状態が出現した直近期間（最大3件）をハイライト表示
- **クライアントサイド完結の統計表カスタマイズ**:
  - 各状態への **インラインラベル編集**（例: `State 0` → `静かなレンジ`）がチャート凡例やカードへ即時反映
  - 細かく分かれすぎた **2状態の統合（マージ）** と統計値（出現回数・合計本数・平均リターン・ボラティリティ・勝率）の再集計・リセット機能
- **アプリ内使い方ガイド**: ヘッダー右上の「使い方」ボタンから、見方や操作手順を確認できるヘルプモーダルを表示

---

## アーキテクチャ

```mermaid
flowchart LR
    User["ユーザー (Browser)"] -->|"HTTPS"| FE["Frontend\nNext.js App Router + Tailwind CSS\nTradingView Lightweight Charts v5\n(Vercel)"]
    FE -->|"POST /api/analyze (JSON)"| BE["Backend\nFastAPI + HUE (tshue)\nDocker / Python 3.11\n(Google Cloud Run / asia-northeast1)"]
    BE -->|"OHLCV 取得"| YF["Yahoo Finance\n(yfinance)"]
```

---

## 技術スタック

| レイヤー | 技術・ライブラリ | 用途・備考 |
| --- | --- | --- |
| **Frontend** | Next.js 15 (App Router) / React 19 / TypeScript | 1画面完結のダークモード金融ダッシュボード |
| **Styling / Icons** | Tailwind CSS 3 / Lucide React | レスポンシブUI・タブラー数値表示 |
| **Charting** | TradingView Lightweight Charts v5 | ローソク足・出来高・`ISeriesPrimitive` 背景帯 |
| **Backend** | Python 3.11+ / FastAPI / Uvicorn / Pydantic | REST API・バリデーション・起動時ウォームアップ |
| **Analysis / Data** | `tshue` (HUE) / `yfinance` / `pandas` / `numpy` | OHLCV取得・特徴量変換・時系列セグメンテーション |
| **Testing** | `pytest` / `httpx` | バックエンドAPI疎通・異常系テスト |
| **Hosting** | Vercel（Frontend） / Google Cloud Run（Backend） | モノレポ分離デプロイ |

---

## 特徴量エンジニアリングと HUE 分割の設計

株価の終値そのものは長期ドリフトを持つため、そのまま HUE には渡さず定常的な特徴量へ変換して Z-score 標準化（平均 0・標準偏差 1、標準偏差 0 の列は 0 埋め）を行います。

### 特徴量セット
- **`standard`（標準）**:
  1. **対数リターン**: $\ln(\text{Close}_t / \text{Close}_{t-1})$
  2. **ローリングボラティリティ**: 対数リターンの 14 期間標準偏差
  3. **相対出来高**: $\ln((\text{Volume}_t + 1) / (\text{MA}_{20}(\text{Volume}) + 1))$
- **`trend`（トレンド重視）**:
  - 上記 3 特徴量に加え、4. **25 期間移動平均乖離率**: $(\text{Close}_t - \text{MA}_{25}) / \text{MA}_{25}$

### 実運用上の工夫
- **起動時ウォームアップ**: `tshue` は初回実行時に内部の Numba JIT コンパイルで十数秒を要するため、FastAPI の `lifespan` イベント内でダミーデータ（`500 x 3`）に対して `segment()` を事前実行し、初回リクエスト遅延を防止しています。
- **金融時系列向けフォールバック**: 標準の `tshue.segment(X)` を最優先で実行し、ノイズの多い日足データ等で 1 状態へ収束した場合のみ、`tshue` 内部のフレーム統計量と MDL ソルバを金融時系列向け感度で適用します。
- **データクリーニングと警告**: MultiIndex 列のフラット化、NaN・異常出来高行の除去を実施。有効行数が 50 未満の場合は `400 Bad Request`、300 未満の場合はレスポンスの `warnings` に注意メッセージを含めます。

---

## API 仕様

### `GET /health`
ヘルスチェック用エンドポイント。

```json
{ "status": "ok" }
```

### `POST /api/analyze`
指定銘柄の株価データを取得し、HUE によるレジーム分割結果と統計サマリーを返却します。

#### リクエスト例
```json
{
  "ticker": "7203.T",
  "period": "5y",
  "interval": "1d",
  "feature_set": "standard"
}
```
- `period`: `"6mo" | "1y" | "3y" | "5y" | "10y"`
- `interval`: `"1d" | "1h"`（`1h` の場合は `yfinance` の制約により `period` は `"6mo"` または `"1y"` のみ許可。それ以外は `422`）
- `feature_set`: `"standard" | "trend"`

#### レスポンス例（`200 OK`）
```json
{
  "ticker": "7203.T",
  "period": "5y",
  "interval": "1d",
  "feature_set": "standard",
  "warnings": [],
  "candles": [
    {
      "time": "2022-01-28",
      "open": 2100.0,
      "high": 2120.0,
      "low": 2090.0,
      "close": 2115.0,
      "volume": 15000000,
      "state": 0
    }
  ],
  "segments": [
    {
      "start_time": "2022-01-28",
      "end_time": "2022-09-05",
      "state": 0,
      "bars": 148
    }
  ],
  "current_state": 1,
  "summaries": [
    {
      "state": 0,
      "occurrences": 2,
      "total_bars": 892,
      "avg_return_pct": 0.057,
      "volatility_pct": 2.136,
      "win_rate_pct": 49.2,
      "recent_periods": ["2023-07-31 ~ 2026-08-17", "2022-01-28 ~ 2022-09-05"]
    }
  ]
}
```
※ `interval == "1d"` のとき `time` は `"YYYY-MM-DD"`、`interval == "1h"` のときは UNIX タイムスタンプ（秒）です。

---

## ディレクトリ構成

```text
stock-regime-app/
├── README.md
├── SPEC.md
├── backend/
│   ├── Dockerfile
│   ├── .gcloudignore
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py          # FastAPI エントリポイント・CORS・ウォームアップ
│   │   ├── schemas.py       # Pydantic リクエスト/レスポンスモデル
│   │   ├── analyzer.py      # yfinance 取得・特徴量作成・tshue 実行・統計集計
│   │   └── config.py        # 設定・定数
│   └── tests/
│       └── test_api.py      # pytest による API 疎通・異常系テスト
└── frontend/
    ├── package.json
    ├── next.config.ts
    ├── tailwind.config.ts
    ├── .env.local.example   # NEXT_PUBLIC_API_URL=http://localhost:8000
    └── src/
        ├── app/
        │   ├── globals.css
        │   ├── layout.tsx
        │   └── page.tsx     # メイン画面（1画面完結）
        ├── components/
        │   ├── ControlBar.tsx         # 銘柄・期間・特徴量セット入力
        │   ├── CurrentRegimeCard.tsx  # 直近の地合いハイライト
        │   ├── RegimeChart.tsx        # Lightweight Charts 本体＋背景色分け
        │   ├── RegimeSummaryTable.tsx # 状態別統計表（ラベル編集・状態マージ）
        │   └── HelpModal.tsx          # 使い方ガイドモーダル
        ├── lib/
        │   ├── api.ts       # バックエンド API クライアント
        │   └── regime.ts    # カラーパレット・状態マージ再集計ロジック
        └── types/
            └── analysis.ts  # API 型定義
```

---

## ローカル開発・テスト手順

### 1. バックエンド (`/backend`)
```bash
cd backend
python -m venv .venv
# Windows (PowerShell): .venv\Scripts\Activate.ps1
# macOS / Linux:        source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

API テスト実行:
```bash
cd backend
pytest -v
```

Docker でローカル起動する場合:
```bash
cd backend
docker build -t stock-regime-api .
docker run --rm -p 8080:8080 -e PORT=8080 -e ALLOWED_ORIGINS="*" stock-regime-api
```

### 2. フロントエンド (`/frontend`)
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```

本番ビルド確認（TypeScript / ESLint チェック含む）:
```bash
cd frontend
npm run build
```

ブラウザで `http://localhost:3000` を開くと、デフォルト銘柄（`7203.T`, 日足 5 年, 標準）の解析が自動実行されます。

---

## デプロイ構成・環境変数

### 環境変数一覧

| 配置先 | 変数名 | デフォルト | 説明 |
| --- | --- | --- | --- |
| Backend (Cloud Run) | `PORT` | `8080` | Uvicorn がリッスンするポート（Cloud Run が自動注入） |
| Backend (Cloud Run) | `ALLOWED_ORIGINS` | `*` | CORS 許可オリジン（カンマ区切りで複数指定可） |
| Frontend (Vercel) | `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | バックエンド API のベース URL |

### Google Cloud Run デプロイ例
```bash
gcloud run deploy stock-regime-api \
  --project=<YOUR_PROJECT_ID> \
  --region=asia-northeast1 \
  --source=./backend \
  --allow-unauthenticated \
  --memory=2Gi \
  --cpu=2 \
  --cpu-boost \
  --timeout=120 \
  --set-env-vars="ALLOWED_ORIGINS=*"
```

### Vercel デプロイ
- Root Directory: `frontend`
- Framework Preset: `Next.js`
- Environment Variable: `NEXT_PUBLIC_API_URL` に Cloud Run のサービス URL を設定

---

## 免責事項
本アプリケーションは統計的な時系列セグメンテーションによる可視化・分析支援を目的としており、特定の有価証券の売買を推奨するものではありません。投資判断はご自身の責任で行ってください。
