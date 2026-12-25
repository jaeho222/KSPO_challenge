import type { NextRequest } from "next/server";

const MAX_BODY = 6 * 1024 * 1024;

/** 브라우저는 같은 도메인만 부르고, 백엔드는 밖으로 열지 않는다. 주소를 실행 시점에 읽으려고 rewrites 대신 쓴다. */
async function proxy(req: NextRequest) {
  const write = req.method !== "GET";
  if (write) {
    // 다른 사이트가 방문자의 쿠키로 글을 쓰게 하지 못하게 막는다.
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host")) {
      return Response.json({ detail: "다른 사이트에서 보낸 요청은 받지 않아요." }, { status: 403 });
    }
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) {
      return Response.json({ detail: "보낸 파일이 너무 커요. 5MB보다 작은 사진을 골라 주세요." }, { status: 413 });
    }
  }
  const base = process.env.API_URL ?? "http://localhost:8000";
  const headers: Record<string, string> = {
    "x-client-ip": req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown",
  };
  for (const name of ["content-type", "cookie"]) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  try {
    const res = await fetch(`${base}${req.nextUrl.pathname}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body: write ? await req.arrayBuffer() : undefined,
      cache: "no-store",
    });
    const out = new Headers();
    for (const name of ["content-type", "set-cookie", "x-content-type-options"]) {
      const value = res.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(res.status === 204 ? null : res.body, { status: res.status, headers: out });
  } catch {
    return Response.json({ detail: "서버에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요." }, { status: 502 });
  }
}

export { proxy as DELETE, proxy as GET, proxy as PATCH, proxy as POST };
