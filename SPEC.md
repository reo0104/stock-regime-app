# SPEC.md — 株価チャート相場レジーム自動色分けWebアプリ

## 1. プロジェクト概要
時系列セグメンテーションライブラリ **HUE (`tshue`)** を用い、株価の時系列データから相場環境（レジーム：静かなレンジ、上昇トレンド、高ボラティリティ局面など）を事前設定なしで自動分割し、ローソク足チャートの背景を状態ごとに色分け表示するWebアプリケーション。

- **フロントエンド**: Next.js (App Router, TypeScript, Tailwind CSS) + TradingView Lightweight Charts → **Vercel** デプロイ想定
- **バックエンド**: FastAPI (Python 3.11+) + `tshue` + `yfinance` + Docker → **Google Cloud Run** デプロイ想定

---

## 2. ディレクトリ構成（モノレポ）

```text
.
├── SPEC.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py          # FastAPIエントリポイント・CORS・ウォームアップ
│   │   ├── schemas.py       # Pydanticリクエスト/レスポンスモデル
│   │   ├── analyzer.py      # yfinance取得・特徴量作成・tshue実行・統計集計
│   │   └── config.py        # 設定・定数
│   └── tests/
│       └── test_api.py      # pytestによるAPI疎通テスト
└── frontend/
    ├── package.json
    ├── next.config.ts
    ├── .env.local.example   # NEXT_PUBLIC_API_URL=http://localhost:8000
    └── src/
        ├── app/
        │   ├── layout.tsx
        │   └── page.tsx     # メイン画面（1画面完結）
        ├── components/
        │   ├── ControlBar.tsx       # 銘柄・期間・特徴量セット入力
        │   ├── RegimeChart.tsx      # Lightweight Charts本体＋背景色分け
        │   ├── CurrentRegimeCard.tsx # 直近の地合いハイライト
        │   └── RegimeSummaryTable.tsx # 状態別統計表（ラベル編集・状態マージ機能付き）
        ├── lib/
        │   └── api.ts       # バックエンドAPIクライアント
        └── types/
            └── analysis.ts  # API型定義
```

---

## 3. バックエンド仕様 (`/backend`)

### 3.1 技術要件・Docker (Cloud Run対応)
- Python 3.11-slim ベースイメージを使用。
- `tshue` のインストールおよび実行に必要なビルドツール（必要に応じて `gcc` 等）を含める。
- 環境変数 `PORT`（デフォルト `8080`）を受け取り、`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8080}` で起動すること。
- **起動時ウォームアップ（重要）**: `tshue` は初回実行時に内部コンパイルで十数秒かかるため、FastAPIの `lifespan` イベント内でダミーデータ（例: `np.random.randn(500, 3)`）に対して `segment()` を1回実行し、初回リクエストの遅延を防ぐこと。
- **CORS**: 環境変数 `ALLOWED_ORIGINS`（カンマ区切り、デフォルト `*`）を許可する設定にする。

### 3.2 データ取得・特徴量エンジニアリング (`analyzer.py`)
1. **データ取得**: `yfinance.download(ticker, period=period, interval=interval, auto_adjust=True)` でOHLCVを取得。
   - MultiIndex列が返る場合は単一階層にフラット化する。
   - 欠損値（NaN）や出来高0の異常行は適切にクリーニングする。
   - データ取得失敗または行数が50未満の場合は `400 Bad Request` で分かりやすい日本語エラーメッセージを返す。
   - 行数が300未満の場合は処理は続行するが、レスポンスの `warnings` に「データ点数が少ないため分割が不安定になる可能性があります」を含める。
2. **特徴量変換**（終値そのものはドリフトするためHUEに渡さない）:
   - `feature_set == "standard"`（デフォルト）:
     1. 対数リターン: ln(Close_t / Close_{t-1})
     2. ローリングボラティリティ: 14期間のリターン標準偏差
     3. 相対出来高: ln((Volume_t + 1) / (20期間平均出来高 + 1))
   - `feature_set == "trend"`:
     - 上記3つに加え、4. 25期間移動平均乖離率: (Close_t - MA_25) / MA_25
   - 計算初期のNaN行は切り落とし、各特徴量をZ-score標準化（平均0、標準偏差1。標準偏差0の列は0埋め）して `tshue.segment(X)` に渡す。
3. **統計サマリー集計**:
   - HUEが返した各状態番号（`state_id`）ごとに以下を計算する:
     - `occurrences`: その状態が連続区間として出現した回数
     - `total_bars`: 合計本数（日数など）
     - `avg_return_pct`: 平均リターン（%）
     - `volatility_pct`: リターンの標準偏差（%）
     - `win_rate_pct`: リターンがプラスだった割合（%）
     - `recent_periods`: 直近の出現区間リスト（例: `["2024-08-01 ~ 2024-08-20", ...]`）

### 3.3 API仕様

#### `GET /health`
- レスポンス: `{"status": "ok"}`

#### `POST /api/analyze`
- **Request JSON**:
```json
{
  "ticker": "7203.T",
  "period": "5y",
  "interval": "1d",
  "feature_set": "standard"
}
```
  - `period`: `"1y" | "3y" | "5y" | "10y" | "6mo"`
  - `interval`: `"1d" | "1h"`（`1h` の場合は `yfinance` の制約に合わせ `period` を `"6mo"` または `"1y"` に制限）
  - `feature_set`: `"standard" | "trend"`

- **Response JSON (`200 OK`)**:
```json
{
  "ticker": "7203.T",
  "period": "5y",
  "interval": "1d",
  "feature_set": "standard",
  "warnings": [],
  "candles": [
    {
      "time": "2021-12-29",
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
      "start_time": "2021-12-29",
      "end_time": "2022-03-15",
      "state": 0,
      "bars": 52
    }
  ],
  "current_state": 2,
  "summaries": [
    {
      "state": 0,
      "occurrences": 4,
      "total_bars": 410,
      "avg_return_pct": 0.02,
      "volatility_pct": 0.85,
      "win_rate_pct": 51.2,
      "recent_periods": ["2025-01-10 ~ 2025-03-20"]
    }
  ]
}
```
※ `interval == "1d"` のとき `time` は `"YYYY-MM-DD"` 文字列、`interval == "1h"` のときは UNIXタイムスタンプ（秒）とする（Lightweight Chartsの仕様に合わせる）。

---

## 4. フロントエンド仕様 (`/frontend`)

### 4.1 UI・デザイン方針
- ダークモード基調のモダンな金融ダッシュボードUI（Tailwind CSS）。
- 1画面完結で、初回アクセス時はデフォルト銘柄（`7203.T`, 日足5年, 標準）を自動またはワンクリックで表示できる。
- 通信中はローディングスピナーと「相場レジームを解析中...」のメッセージを表示。エラー時はアラートバナーで表示。

### 4.2 コンポーネント要件
1. **ControlBar**:
   - 銘柄コード入力欄（プリセットボタン付き: `7203.T (トヨタ)`, `^N225 (日経平均)`, `NVDA`, `9984.T (SBG)`）
   - 期間・足種セレクタ（`日足 5年 [推奨]`, `日足 10年`, `日足 3年`, `1時間足 半年`）
   - 特徴量セット切替（`標準`, `トレンド重視`）
   - 「解析実行」ボタン
2. **CurrentRegimeCard**:
   - 直近のローソク足が属する状態（例: `State 2`）を色付きバッジで強調表示。
   - 過去に同じ状態が出現した期間を最大3件表示。
3. **RegimeChart (TradingView Lightweight Charts)**:
   - メインペイン: ローソク足シリーズ（`CandlestickSeries`）
   - **背景色分け**: 各 `state` に固定カラーパレット（半透明RGBA、最低10色用意し循環）を割り当て、チャートの背景帯として描画する。
     - 実装方式: Lightweight Charts v4/v5 の `ISeriesPrimitive`（カスタム背景描画プラグイン）または専用の背景用シリーズを用いて、ズーム・パンに完全追従させること。
   - サブエリア（下部）: 出来高ヒストグラム（状態の色、または陽線/陰線で色分け）。
   - クロスヘア移動時に、その時点の日時・OHLCV・状態番号（＋ユーザー設定ラベル）をチャート左上の凡例にリアルタイム表示。
4. **RegimeSummaryTable**:
   - 各状態の統計表（状態色バッジ、編集可能なラベル入力欄、出現回数、合計本数、平均リターン、ボラティリティ、勝率）。
   - **インタラクティブ機能（クライアントサイド完結）**:
     - ラベルのインライン編集（例: `State 0` → `静かなレンジ`）がチャート凡例やカードに即時反映される。
     - 2つの状態を選択して「統合（マージ）」できるボタン（HUEが細かく分けすぎた状態を人間がまとめられるようにする。マージ時は統計値もクライアント側で再計算または再集計する）。

---

## 5. ローカル検証・完了条件（Antigravityへのチェックリスト）

実装完了後、以下のすべてを実行・確認してから報告すること。

1. **バックエンド単体確認**:
   - `pytest` で `/health` と `/api/analyze`（`7203.T`, `5y`, `1d`）のテストが通ること。
   - レスポンスに `candles`, `segments`, `summaries` が含まれ、2つ以上の状態に分かれていること。
   - 存在しない銘柄（例: `INVALID_TICKER_9999`）で `400` エラーが返ること。
2. **フロントエンドビルド確認**:
   - `npm run build` がTypeScriptエラー・ESLintエラーなく通ること。
3. **結合動作確認**:
   - バックエンド・フロントエンドをローカル起動し、ブラウザで `7203.T` を解析してローソク足＋レジーム背景帯＋統計表が正常に描画されること。
   - 状態ラベルの編集および状態の統合（マージ）操作でエラーが出ず、表示が更新されること。
