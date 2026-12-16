import { writeFileSync } from "node:fs";
import { z } from "zod";
import { rpc } from "../lib/server";
const input = z.toJSONSchema(rpc, {
  target: "draft-2020-12",
  io: "input",
}) as Record<string, unknown>;
delete input.$schema;
const responses: Record<string, unknown> = {
  "200": {
    description:
      "Returns connection state plus the authenticated session snapshot if present. Signup may return verify=true instead.",
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties: {
            connected: { type: "boolean" },
            verify: { type: "boolean" },
            session: {
              type: "object",
              properties: {
                user: { type: "string" },
                active: { type: "string" },
                revision: { type: "integer" },
                email: { type: "string" },
                spaces: { type: "array", items: { type: "object" } },
                members: { type: "array", items: { type: "object" } },
                data: {
                  type: "object",
                  description:
                    "See Data and Session in lib/model.ts for the complete record shapes.",
                },
              },
            },
          },
        },
      },
    },
  },
};
for (const [status, description] of Object.entries({
  400: "Invalid request",
  401: "Sign-in required",
  403: "Origin or permission denied",
  409: "Revision or duplicate conflict",
  413: "Request too large",
  415: "Expected JSON",
  422: "Invalid ledger operation",
  429: "Rate limited",
  503: "Service not configured or unavailable",
})) {
  responses[status] = {
    description,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["error"],
          properties: { error: { type: "string" } },
        },
      },
    },
  };
}
const security = [{}, { cookie: [] }];
writeFileSync(
  "docs/openapi.json",
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: { title: "ClearDue workspace API", version: "1.0.0" },
      components: {
        securitySchemes: {
          cookie: { type: "apiKey", in: "cookie", name: "cd_session" },
        },
      },
      paths: {
        "/api/workspace": {
          get: {
            summary: "Read session or signed-out connection state",
            security,
            responses,
          },
          post: {
            summary:
              "Submit an authenticated workspace command or account operation",
            description:
              "Use a same-origin browser request with credentials. Supply space, revision and a new UUID key for each mutate command. Reuse the same key and payload on retry.",
            parameters: [
              {
                in: "header",
                name: "X-ClearDue",
                required: true,
                schema: { type: "string", const: "1" },
              },
            ],
            requestBody: {
              required: true,
              content: { "application/json": { schema: input } },
            },
            security,
            responses,
          },
        },
      },
    },
    null,
    2,
  ) + "\n",
);
