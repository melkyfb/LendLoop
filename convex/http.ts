import { ConvexError } from "convex/values";
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "./lib/signing";
import { verifiedPrimary } from "./users";
const http = httpRouter();
const reject = (status = 400) => new Response(null, { status });
http.route({
  path: "/api/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const token = process.env.OVERDUE_TOKEN;
    if (!token || req.headers.get("Authorization") !== "Bearer " + token)
      return reject(401);
    const cursor = new URL(req.url).searchParams.get("cursor") || null;
    try {
      const result = await ctx.runQuery(internal.automation.overdue, {
        cursor,
      });
      const page = await Promise.all(
        result.page.map(async ({ clerkId, ...loan }) => {
          try {
            return {
              ...loan,
              recipientEmail: (await verifiedPrimary(clerkId)).email,
            };
          } catch (error) {
            if (
              error instanceof ConvexError &&
              error.data === "A verified primary email is required"
            )
              return null;
            throw error;
          }
        }),
      );
      return Response.json(
        { ...result, page: page.filter(Boolean) },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return reject(503);
    }
  }),
});
const routes = {
  "/api/claim": "claim",
  "/api/outcome": "outcome",
  "/api/loans/reminder-status": "reminder",
  "/api/error": "error",
};
function valid(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 256;
}
for (const [path, type] of Object.entries(routes)) {
  http.route({
    path,
    method: "POST",
    handler: httpAction(async (ctx, req) => {
      const raw = await req.text();
      if (raw.length > 4096) return reject(413);
      if (!(await verify(raw, req.headers, process.env.CALLBACK_SECRET ?? "")))
        return reject(401);
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return reject();
      }
      if (data?.type !== type) return reject();
      const count = Object.keys(data).length;
      const { executionId, node, key, loanId, status } = data;
      let ok: boolean;
      if (type === "error") {
        if (
          count !== 4 ||
          !valid(executionId) ||
          !["Notify", "Remind", "Unknown"].includes(node) ||
          data.code !== "WORKFLOW_FAILED"
        )
          return reject();
        ok = await ctx.runMutation(internal.automation.workflowError, {
          node,
          executionId,
        });
      } else {
        if (!valid(key) || !valid(loanId)) return reject();
        if (type === "claim") {
          if (count !== 3) return reject();
          return Response.json({
            claimed: await ctx.runMutation(internal.automation.claim, {
              key,
              loanId,
            }),
          });
        }
        if (count !== 4 || !["sent", "failed", "review"].includes(status))
          return reject();
        ok = await ctx.runMutation(internal.automation.outcome, {
          key,
          loanId,
          status,
          reminder: type === "reminder",
        });
      }
      return ok ? Response.json({ ok }) : reject(409);
    }),
  });
}
export default http;
