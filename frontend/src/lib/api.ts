import type {
  AnalyzeRequest,
  AnalyzeResponse,
  BatchAnalyzeRequest,
  BatchAnalyzeResponse,
} from "@/types/analysis";

const DEFAULT_API_URL = "http://localhost:8000";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!configured) {
    return DEFAULT_API_URL;
  }
  return configured.replace(/\/+$/, "");
}

async function parseErrorMessage(response: Response): Promise<string> {
  let message = `APIエラーが発生しました (HTTP ${response.status})`;
  try {
    const errorBody = (await response.json()) as {
      detail?: string | Array<{ msg?: string }>;
    };
    if (typeof errorBody.detail === "string" && errorBody.detail.length > 0) {
      message = errorBody.detail;
    } else if (Array.isArray(errorBody.detail) && errorBody.detail[0]?.msg) {
      message = errorBody.detail[0].msg;
    }
  } catch {
    // JSONパース失敗時はデフォルトメッセージを使用
  }
  return message;
}

export async function analyzeStock(
  payload: AnalyzeRequest,
  signal?: AbortSignal
): Promise<AnalyzeResponse> {
  const url = `${getApiBaseUrl()}/api/analyze`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as AnalyzeResponse;
}

export async function analyzeStocksBatch(
  payload: BatchAnalyzeRequest,
  signal?: AbortSignal
): Promise<BatchAnalyzeResponse> {
  const url = `${getApiBaseUrl()}/api/analyze/batch`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as BatchAnalyzeResponse;
}
