import { ApiError, api, sessionToken } from "../../lib/api";

/** Passes the browser's push subscription to the API with the signed-in session. */
async function forward(req: Request, method: "POST" | "DELETE") {
  const token = await sessionToken();
  if (!token) return Response.json({ error: "Please sign in." }, { status: 401 });
  try {
    await api("/api/me/push", { method, token, body: await req.json() });
    return new Response(null, { status: 204 });
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 500;
    return Response.json({ error: (err as Error).message }, { status });
  }
}

export const POST = (req: Request) => forward(req, "POST");
export const DELETE = (req: Request) => forward(req, "DELETE");
