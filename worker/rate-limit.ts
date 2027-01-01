type Limiter = { limit(o: { key: string }): Promise<{ success: boolean }> };
export type RateEnv = { AUTH_LIMITER?: Limiter; API_LIMITER?: Limiter };

const AUTH = /auth\.(login|register|changePassword)/;

/** حد الطلبات قبل لمس قاعدة البيانات. يرجع رد 429 بصيغة tRPC، أو null للسماح. */
export async function rateLimit(request: Request, env: RateEnv): Promise<Response | null> {
  if (request.method === "OPTIONS") return null;
  const path = decodeURIComponent(new URL(request.url).pathname);
  if (!path.startsWith("/api/trpc/")) return null;
  const calls = path.slice("/api/trpc/".length).split(",");
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const isAuth = AUTH.test(path);
  const limiter = isAuth ? env.AUTH_LIMITER : env.API_LIMITER;
  if (!limiter) return null;
  // حد كل جلسة على حدة؛ العنوان وحده قد يتشاركه آلاف مستخدمي الهاتف
  const token = request.headers.get("Authorization")?.slice(-32);
  // محاولات الدخول المجمّعة في طلب واحد تُحتسب كلها
  const hits = isAuth ? Math.min(calls.length, 11) : 1;
  try {
    for (let i = 0; i < hits; i++) {
      const { success } = await limiter.limit({ key: isAuth ? `auth:${ip}` : `api:${token ?? ip}` });
      if (!success) {
        const one = { error: { json: { message: "طلبات كثيرة، انتظر دقيقة ثم حاول مجدداً", code: -32029, data: { code: "TOO_MANY_REQUESTS", httpStatus: 429 } } } };
        const body = new URL(request.url).searchParams.get("batch") ? calls.map(() => one) : one;
        return Response.json(body, { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
      }
    }
  } catch (e) {
    console.error("[rate-limit]", e);
  }
  return null;
}
