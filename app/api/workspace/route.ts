import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { execute, ApiError, localAuth, rpc } from "@/lib/server";
import { RuleError } from "@/lib/model";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const fail = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers });
async function serve(req: NextRequest) {
  const reqId = crypto.randomUUID();
  try {
    const host = req.headers.get("host") || "";
    const loop = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
    if (localAuth() && !loop)
      return fail("Local accounts require a loopback address.", 403);
    let raw: unknown = { op: "read" };
    if (req.method === "POST") {
      if (
        req.headers.get("origin") !==
          (process.env.APP_ORIGIN || (loop ? "http://" : "https://") + host) ||
        req.headers.get("x-cleardue") !== "1"
      )
        return fail("Origin check failed.", 403);
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        return fail("JSON required.", 415);
      const text = await req.text();
      if (text.length > 750000)
        return fail("Split this import into smaller files.", 413);
      raw = JSON.parse(text);
    }
    const request = rpc.parse(raw);
    const result = await execute(
      request,
      req.cookies.get("cd_session")?.value || "",
      process.env.VERCEL
        ? req.headers.get("x-vercel-forwarded-for") || "shared"
        : "local",
    );
    const res = NextResponse.json(result.body, { headers });
    if (result.cookie !== undefined)
      res.cookies.set("cd_session", result.cookie, {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: !loop || !!process.env.VERCEL,
        maxAge: result.cookie ? 28800 : 0,
      });
    return res;
  } catch (e) {
    if (e instanceof ApiError) return fail(e.message, e.status);
    if (e instanceof RuleError) return fail(e.message, 422);
    if (e instanceof ZodError)
      return fail(
        "Check the fields. " +
          (e.issues[0].path.join(" ") || "Invalid request") +
          " — " +
          e.issues[0].message,
        400,
      );
    if (e instanceof SyntaxError) return fail("Malformed request.", 400);
    if ((e as { code?: string }).code === "23505")
      return fail("A record with this identifier exists.", 409);
    console.error(JSON.stringify({ event: "workspace_request_failed", reqId }));
    return fail(
      "Workspace unavailable. Refresh to verify your last change. Reference " +
        reqId.slice(0, 8),
      503,
    );
  }
}
export { serve as POST, serve as GET };
