export class ApiError extends Error {}

/** 브라우저에서 API를 부른다. 실패하면 화면에 그대로 보여줄 문장을 던진다. */
export async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body && !form ? { "content-type": "application/json" } : undefined,
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("인터넷 연결이 끊긴 것 같아요. 연결을 확인하고 다시 눌러 주세요.");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(typeof data?.detail === "string" ? data.detail : "처리하지 못했어요. 잠시 뒤에 다시 해주세요.");
  return data as T;
}

export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : "처리하지 못했어요. 잠시 뒤에 다시 해주세요.");
