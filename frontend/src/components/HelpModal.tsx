"use client";

import React, { useEffect } from "react";
import {
  BookOpen,
  GitMerge,
  Layers,
  MousePointerClick,
  Sparkles,
  Tag,
  X,
} from "lucide-react";

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* モーダルヘッダー */}
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400 ring-1 ring-sky-500/40">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="help-modal-title"
                className="text-base font-bold text-slate-100"
              >
                使い方ガイド
              </h2>
              <p className="text-xs text-slate-400">
                HUE 相場レジーム自動色分けチャートの見方と操作方法
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ヘルプを閉じる"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* コンテンツ */}
        <div className="space-y-5 p-5 text-sm leading-relaxed text-slate-300">
          {/* 1. 背景色分けの見方 */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-sky-300">
              <Layers className="h-4 w-4" />
              1. チャートの背景色分け（相場レジーム）の見方
            </h3>
            <p className="text-xs text-slate-300">
              時系列セグメンテーションアルゴリズム <strong>HUE (tshue)</strong>{" "}
              が、株価の値動き（リターン・ボラティリティ・出来高など）から相場環境を事前設定なしで自動分割し、ローソク足チャートの背景を状態（
              <code className="rounded bg-slate-800 px-1 py-0.5 text-sky-300">
                State 0, 1, 2...
              </code>
              ）ごとに色分けします。
            </p>
            <ul className="mt-2.5 list-disc space-y-1 pl-5 text-xs text-slate-400">
              <li>
                <strong className="text-slate-200">同じ色の背景帯</strong>
                は、過去に似た地合い（静かなレンジ、上昇トレンド、高ボラティリティ局面など）が出現したことを示します。
              </li>
              <li>
                画面上部の「直近の相場レジーム」カードでは、現在の相場が過去のいつ頃と似た状態かを最大3件まで確認できます。
              </li>
            </ul>
          </section>

          {/* 2. 特徴量セット・操作 */}
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-300">
                <Sparkles className="h-4 w-4" />
                2. 特徴量セットの違い
              </h3>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="font-semibold text-slate-200">標準</dt>
                  <dd className="text-slate-400">
                    対数リターン・14期間ボラティリティ・20期間相対出来高を使用。値動きの荒さや商いの変化を捉えます。
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-200">トレンド重視</dt>
                  <dd className="text-slate-400">
                    上記に「25期間移動平均乖離率」を追加。上昇・下落トレンドの局面差をより反映します。
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <MousePointerClick className="h-4 w-4" />
                3. チャート操作・銘柄入力
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-400">
                <li>
                  <strong className="text-slate-200">銘柄コード:</strong>{" "}
                  日本株は末尾に{" "}
                  <code className="rounded bg-slate-800 px-1 text-slate-200">
                    .T
                  </code>
                  （例: 6758.T）、米国株はティッカーそのまま（例: AAPL, MSFT）を入力できます。
                </li>
                <li>
                  <strong className="text-slate-200">ズーム・パン:</strong>{" "}
                  マウスホイールで拡大縮小、ドラッグで左右スクロールが可能です。
                </li>
                <li>
                  <strong className="text-slate-200">凡例表示:</strong>{" "}
                  カーソルを合わせると、左上にその時点の OHLCV と状態ラベルが表示されます。
                </li>
              </ul>
            </div>
          </section>

          {/* 3. インタラクティブ機能 */}
          <section className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-purple-300">
              <GitMerge className="h-4 w-4" />
              4. 統計表でのカスタマイズ（ラベル編集・状態マージ）
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 text-xs">
                <Tag className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <p className="font-semibold text-slate-200">
                    カスタムラベル編集
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    表の入力欄に「静かなレンジ」「高ボラ急落」などの名前を付けると、チャート凡例や直近カードに即時反映されます。
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-xs">
                <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div>
                  <p className="font-semibold text-slate-200">
                    2状態の統合（マージ）
                  </p>
                  <p className="mt-0.5 text-slate-400">
                    細かく分かれすぎた2つの状態にチェックを入れて「統合（マージ）」を押すと、1つにまとめて統計を再集計できます。「統合をリセット」でいつでも元に戻せます。
                  </p>
                </div>
              </div>
            </div>
          </section>

          <p className="text-[11px] text-slate-500">
            ※ 本アプリは統計的な時系列セグメンテーションによる可視化ツールであり、特定の銘柄の売買を推奨するものではありません。
          </p>
        </div>

        {/* フッター */}
        <div className="flex justify-end border-t border-slate-800 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
