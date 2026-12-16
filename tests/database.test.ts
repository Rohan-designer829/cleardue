import { test } from "node:test";
import assert from "node:assert/strict";
import { closeDb, execute, rpc } from "../lib/server";
import { id, day, defaults, customerDefaults, ledger } from "../lib/model";
import postgres from "postgres";
test(
  "PostgreSQL integration — concurrency, idempotency, RLS, scoped roles and invitation",
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    process.env.LOCAL_AUTH = "1";
    const sql = postgres(process.env.DATABASE_URL!);
    let token = "";
    const auth = (body: unknown, t = token) =>
      execute(rpc.parse(body), t, "test-" + id());
    const signup = (email: string) =>
      auth({ op: "signup", email, name: "A", password: "long-test-pass" });
    const create = async (name: string) =>
      (await auth({ op: "create", org: { ...defaults, name } })).body.session!;
    try {
      const emailA = id() + "@example.org",
        emailB = id() + "@example.org";
      const cookie = (await signup(emailA)).cookie!;
      token = cookie;
      const A = await create("First");
      const mutate = async (
        space: string,
        revision: number,
        command: unknown,
        key = id(),
      ) =>
        (await auth({ op: "mutate", key, revision, space, command })).body
          .session!;
      const customer = {
        op: "customer",
        values: { ...customerDefaults, name: "Acme" },
      };
      const c = await mutate(A.active, 0, customer);
      const issue = {
        op: "invoice",
        values: {
          number: "A1",
          customerId: c.data!.customers[0].id,
          issued: day(),
          due: day(),
          net: "10000",
          tax: "0",
          discount: "0",
          owner: "Me",
          memo: "",
        },
        draft: false,
      };
      const inv = await mutate(A.active, 1, issue);
      const payment = {
        op: "payment",
        invoiceId: inv.data!.invoices[0].id,
        date: day(),
        method: "UPI",
        amount: "4000",
        reference: "TX1",
      };
      const key = id();
      await mutate(A.active, 2, payment, key);
      const again = await mutate(A.active, 2, payment, key);
      assert.equal(ledger(again.data!)[0].balance, 600000);
      await assert.rejects(
        mutate(A.active, 3, { ...payment, amount: "6001", reference: "TX2" }),
        /positive/,
      );
      const both = await Promise.allSettled(
        ["TX2", "TX3"].map((reference) =>
          mutate(A.active, 3, { ...payment, reference, amount: "6000" }),
        ),
      );
      assert.equal(both.filter((o) => o.status === "fulfilled").length, 1);
      const s = (await auth({ op: "read" })).body.session!;
      assert.equal(ledger(s.data!)[0].balance, 0);
      assert.equal(s.data!.activity.length, 4);
      const invite = (
        await auth({
          op: "invite",
          space: A.active,
          email: emailB,
          role: "Auditor",
        })
      ).body.session!.invite;
      token = (await signup(emailB)).cookie!;
      const B = await create("Second");
      await assert.rejects(auth({ op: "switch", space: A.active }), /denied/);
      await assert.rejects(mutate(A.active, 5, customer), /denied/);
      await assert.rejects(mutate(B.active, 0, issue), /customer/);
      const b = await mutate(B.active, 0, customer);
      const issued = await mutate(B.active, 1, {
        ...issue,
        values: { ...issue.values, customerId: b.data!.customers[0].id },
      });
      assert.equal(issued.data!.invoices.length, 1);
      await sql.begin(async (t) => {
        const [user] =
          await t`select id from cleardue.accounts where email=${emailB}`;
        await t`select set_config('app.actor',${user.id},true),set_config('app.space',${A.active},true)`;
        await t`set local role cleardue_runtime`;
        assert.equal((await t`select * from cleardue.invoices`).length, 0);
        assert.equal(
          (await t`update cleardue.customers set payload=payload returning id`)
            .length,
          0,
        );
      });
      const joined = await auth({ op: "join", code: invite });
      assert.equal(joined.body.session!.active, A.active);
      await assert.rejects(mutate(A.active, 5, customer), /Read-only/);
      await assert.rejects(auth({ op: "join", code: invite }));
      await auth({ op: "logout" });
      assert.equal((await auth({ op: "read" })).body.session, undefined);
      const login = await auth({
        op: "login",
        email: emailB,
        password: "long-test-pass",
      });
      assert.equal(login.body.session!.spaces.length, 2);
    } finally {
      await closeDb();
      await sql.end();
    }
  },
);
