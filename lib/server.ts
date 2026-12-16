import postgres from "postgres";
import {
  createHash,
  randomBytes,
  scrypt as scryptNode,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  orgSchema,
  commands,
  id,
  check,
  RuleError,
  type Data,
  type Session,
  type Space,
  type Role,
} from "./model";
import { apply } from "./service";
const scrypt = promisify(scryptNode);
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("hex");
const email = z.email().max(200).toLowerCase();
const name = z.string().trim().min(1).max(70);
const password = z.string().min(10, "Use at least 10 characters.").max(128);
const auth = z.object({
  email,
  password,
  name: name.optional(),
  op: z.enum(["login", "signup"]),
});
export const rpc = z.union([
  auth,
  z.discriminatedUnion("op", [
    z.object({ op: z.literal("create"), org: orgSchema }),
    z.object({ op: z.literal("switch"), space: z.uuid() }),
    z.object({
      op: z.literal("join"),
      code: z.string().regex(/^[a-f0-9]{64}$/),
    }),
    z.object({
      op: z.literal("invite"),
      space: z.uuid(),
      email,
      role: z.enum(["Operator", "Auditor"]),
    }),
    z.object({
      op: z.literal("mutate"),
      space: z.uuid(),
      revision: z.number().int().nonnegative(),
      key: z.uuid(),
      command: commands,
    }),
    z.object({ op: z.literal("logout") }),
    z.object({ op: z.literal("read") }),
  ]),
]);
type RequestBody = z.infer<typeof rpc>;
let pg: ReturnType<typeof postgres> | undefined;
function db() {
  return (pg ??= postgres(process.env.DATABASE_URL!, {
    max: 4,
    prepare: false,
    idle_timeout: 15,
    connect_timeout: 8,
    transform: { undefined: null },
  }));
}
export const closeDb = async () => {
  await pg?.end();
  pg = undefined;
};
type Tx = postgres.TransactionSql;
export const localAuth = () =>
  !process.env.VERCEL && process.env.LOCAL_AUTH === "1";
export const ready = () =>
  !!(
    process.env.DATABASE_URL &&
    (localAuth() ||
      (process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY))
  );
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function limit(bucket: string, ceiling: number) {
  const sql = db();
  const result =
    await sql`insert into cleardue.throttle as t (bucket,count,expires) values(${digest(bucket)},1,now()+interval '10 minutes')
 on conflict(bucket) do update set count=case when t.expires<now() then 1 else t.count+1 end,expires=case when t.expires<now() then excluded.expires else t.expires end returning count`;
  if (result[0].count > ceiling)
    throw new ApiError("Too many attempts. Try again in 10 minutes.", 429);
}
async function identify(cmd: z.infer<typeof auth>) {
  const sql = db(),
    { op, email, password } = cmd;
  await limit("auth-" + email, 15);
  if (op === "signup") check(cmd.name, "Enter your name.");
  if (localAuth()) {
    if (op === "signup") {
      const salt = secret(),
        hash = (await scrypt(password, salt, 64)) as Buffer;
      const [account] =
        await sql`insert into cleardue.accounts(id,email,display_name,password_hash) values(${id()},${email},${cmd.name!},${salt + ":" + hash.toString("hex")}) on conflict(email) do nothing returning id`;
      check(account, "This address is already registered. Sign in instead.");
      return account.id as string;
    }
    const [acc] =
      await sql`select id,password_hash from cleardue.accounts where email=${email}`;
    const [salt, stored] = (
      acc?.password_hash || secret() + ":" + secret() + secret()
    ).split(":");
    const actual = (await scrypt(password, salt, 64)) as Buffer;
    if (
      !timingSafeEqual(actual, Buffer.from(stored, "hex")) ||
      !acc?.password_hash
    )
      throw new ApiError("Email or password is incorrect.", 401);
    return acc.id as string;
  }
  const client = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );
  const result =
    op === "signup"
      ? await client.auth.signUp({
          email,
          password,
          options: { data: { name: cmd.name } },
        })
      : await client.auth.signInWithPassword({ email, password });
  if (result.error) {
    if ((result.error.status || 500) >= 500 || !result.error.status)
      throw new ApiError("Authentication service unavailable. Try later.", 503);
    throw new ApiError(
      "Authentication failed. Check email confirmation and credentials.",
      401,
    );
  }
  if (!result.data.session && op === "signup") return null;
  const { data, error } = await client.auth.getUser();
  if (
    error ||
    !data.user?.email_confirmed_at ||
    data.user.email?.toLowerCase() !== email
  )
    throw new ApiError("Verify your email before signing in.", 401);
  const account =
    await sql`insert into cleardue.accounts(id,provider_id,email,display_name) values(${id()},${data.user.id},${email},${String(data.user.user_metadata.name || email.split("@")[0]).slice(0, 70)})
 on conflict(provider_id) do update set email=excluded.email returning id`;
  return account[0].id as string;
}
const tables = {
  customers: "customers",
  invoices: "invoices",
  entries: "ledger_entries",
  blockers: "blockers",
  activity: "audit_events",
} as const;
async function fetchData(t: Tx, space: string, org: Data["org"]) {
  const rows = await t`
 select
 (select jsonb_agg(payload order by payload->>'name') from cleardue.customers where tenant_id=${space}) as customers,
 (select jsonb_agg(payload order by payload->>'issued' desc,payload->>'number' desc) from cleardue.invoices where tenant_id=${space}) as invoices,
 (select jsonb_agg(payload order by payload->>'date' desc) from cleardue.ledger_entries where tenant_id=${space}) as entries,
 (select jsonb_agg(payload) from cleardue.blockers where tenant_id=${space}) as blockers,
 (select jsonb_agg(payload order by seq desc) from cleardue.audit_events where tenant_id=${space}) as activity`;
  const r = rows[0];
  return {
    org,
    customers: r.customers || [],
    invoices: r.invoices || [],
    entries: r.entries || [],
    blockers: r.blockers || [],
    activity: r.activity || [],
  } as Data;
}
async function save(
  t: Tx,
  space: string,
  actor: string,
  before: Data,
  after: Data,
) {
  for (const key of Object.keys(tables) as (keyof typeof tables)[]) {
    const old = new Map(before[key].map((o) => [o.id, JSON.stringify(o)]));
    const changed = after[key].filter(
      (o) => old.get(o.id) !== JSON.stringify(o),
    );
    if (!changed.length) continue;
    const values = JSON.stringify(changed.reverse());
    if (key === "activity") {
      await t`insert into cleardue.audit_events(tenant_id,id,payload,actor)
   select ${space},(v->>'id')::uuid,v,${actor} from jsonb_array_elements(${values}::text::jsonb) v`;
    } else if (key === "entries") {
      await t`insert into cleardue.ledger_entries(tenant_id,id,payload)
   select ${space},(v->>'id')::uuid,v from jsonb_array_elements(${values}::text::jsonb) v`;
    } else {
      await t`insert into cleardue.${t(tables[key])}(tenant_id,id,payload)
   select ${space},(v->>'id')::uuid,v from jsonb_array_elements(${values}::text::jsonb) v
   on conflict(tenant_id,id) do update set payload=excluded.payload`;
    }
  }
}
export async function execute(
  cmd: RequestBody,
  token: string,
  ip: string,
): Promise<{
  body: { session?: Session; verify?: boolean; connected: boolean };
  cookie?: string;
}> {
  const connected = ready();
  if (!connected) {
    if (cmd.op === "read") return { body: { connected } };
    throw new ApiError("Database and authentication are not connected.", 503);
  }
  const sql = db();
  if (cmd.op === "login" || cmd.op === "signup") {
    await limit("ip-" + ip, 80);
    const account = await identify(cmd);
    if (!account) return { body: { connected, verify: true } };
    const newToken = secret();
    await sql`insert into cleardue.sessions(token_hash,account_id,expires) values(${digest(newToken)},${account},now()+interval '8 hours')`;
    const first = await execute({ op: "read" }, newToken, ip);
    return { ...first, cookie: newToken };
  }
  if (cmd.op === "logout") {
    if (token)
      await sql`delete from cleardue.sessions where token_hash=${digest(token)}`;
    return { body: { connected }, cookie: "" };
  }
  const [user] = token
    ? await sql`select a.id,a.email,a.display_name,s.active from cleardue.sessions s join cleardue.accounts a on a.id=s.account_id where token_hash=${digest(token)} and expires>now()`
    : [];
  if (!user) {
    if (cmd.op === "read") return { body: { connected } };
    throw new ApiError("Session expired. Sign in to continue.", 401);
  }
  if (cmd.op !== "read") await limit("user-" + user.id, 400);
  const result = await sql.begin(async (t) => {
    let active = user.active as string,
      invite: string | undefined;
    if (cmd.op === "create") {
      active = id();
      await t`insert into cleardue.organisations(id,settings) values(${active},${JSON.stringify(cmd.org)}::text::jsonb)`;
      await t`insert into cleardue.memberships values(${active},${user.id},'Admin')`;
    }
    if (cmd.op === "join") {
      const [inv] =
        await t`delete from cleardue.invitations where token_hash=${digest(cmd.code)} and email=${user.email} and expires>now() returning tenant_id,role`;
      check(inv, "Invitation expired or issued to a different email.");
      active = inv.tenant_id;
      await t`insert into cleardue.memberships values(${active},${user.id},${inv.role}) on conflict do nothing`;
    }
    const spaces = await t<
      Space[]
    >`select o.id, o.settings->>'name' as name, m.role from cleardue.memberships m join cleardue.organisations o on o.id=m.tenant_id where m.account_id=${user.id} order by o.id`;
    if ("space" in cmd) active = cmd.space;
    if (!active) active = spaces[0]?.id || "";
    const session: Session = {
      user: user.display_name,
      email: user.email,
      spaces: [...spaces],
      active,
      revision: 0,
      members: [],
    };
    if (!active) return session;
    const current = spaces.find((o) => o.id === active);
    if (!current) throw new ApiError("Workspace access denied.", 403);
    if (
      cmd.op === "switch" ||
      cmd.op === "create" ||
      cmd.op === "join" ||
      !user.active
    )
      await t`update cleardue.sessions set active=${active} where token_hash=${digest(token)}`;
    if (cmd.op === "invite") {
      if (current.role !== "Admin")
        throw new ApiError("Only admins can invite members.", 403);
      invite = secret();
      await t`insert into cleardue.invitations values(${digest(invite)},${active},${cmd.email},${cmd.role},now()+interval '48 hours')`;
      session.invite = invite;
    }
    const members = await t<
      { email: string; role: Role }[]
    >`select email,role from cleardue.memberships m join cleardue.accounts a on m.account_id=a.id where tenant_id=${active}`;
    session.members = [...members];
    // Serialize mutations and hold shared locks for consistent multi-table snapshots.
    const [org] =
      cmd.op === "mutate" || cmd.op === "invite"
        ? await t`select * from cleardue.organisations where id=${active} for update`
        : await t`select * from cleardue.organisations where id=${active} for share`;
    session.revision = org.revision;
    current.name = org.settings.name;
    await t`select set_config('app.actor',${user.id},true),set_config('app.space',${active},true)`;
    await t`set local role cleardue_runtime`;
    const before = await fetchData(t, active, org.settings);
    session.data = before;
    if (cmd.op === "mutate" || cmd.op === "invite") {
      if (current.role === "Auditor")
        throw new ApiError("Read-only access.", 403);
      let after: Data;
      if (cmd.op === "mutate") {
        const hash = digest(user.id + JSON.stringify(cmd.command));
        const [used] =
          await t`select request_hash from cleardue.command_log where tenant_id=${active} and id=${cmd.key}`;
        if (used) {
          check(
            hash === used.request_hash,
            "This request key was already used for another operation.",
          );
          return session;
        }
        if (session.revision !== cmd.revision)
          throw new ApiError(
            "Another change was saved. Refresh before retrying.",
            409,
          );
        after = apply(before, cmd.command, user.display_name, current.role);
        await t`insert into cleardue.command_log values(${active},${cmd.key},${hash})`;
      } else {
        after = structuredClone(before);
        after.activity.unshift({
          id: id(),
          at: new Date().toISOString(),
          action: "Invitation created",
          detail: cmd.email + " · " + cmd.role,
          who: user.display_name,
          invoiceId: "",
        });
      }
      await save(t, active, user.id, before, after);
      await t`update cleardue.organisations set revision=revision+1 where id=${active}`;
      if (cmd.op === "mutate" && cmd.command.op === "settings") {
        await t`reset role`;
        await t`update cleardue.organisations set settings=${JSON.stringify(after.org)}::text::jsonb where id=${active}`;
        current.name = after.org.name;
      }
      session.data = after;
      session.revision++;
    }
    return session;
  });
  return { body: { connected, session: result as Session } };
}
