import { test, expect } from "@playwright/test";
import { database, owner, foreign } from "./database";
import type { Item } from "../src/api";
test("atomic organization, independent queues and safe retries", async () => {
  const db = await database();
  try {
    const add = async (
      kind: string,
      title: string,
      parent: string | null = null,
    ) => {
      const id = crypto.randomUUID();
      await db.rpc(owner, { request_id: id, item_kind: kind, title, parent });
      return id;
    };
    const a = await add("board", "Work"),
      b = await add("board", "Home");
    const l = await add("regular", "Inbox", a),
      m = await add("regular", "Next", a),
      n = await add("regular", "Home queue", b);
    const t = await add("ordinary", "Read", l),
      u = await add("ordinary", "Write", l),
      v = await add("ordinary", "Rest", n);
    const change = (id: string, extra: Record<string, unknown>) => ({
      id,
      revision: 0,
      request_id: crypto.randomUUID(),
      ...extra,
    });
    const organize = (
      input: Record<string, unknown>,
      user: string | null = owner,
    ) => db.rpc(user, input, "organize");
    await db.rpc(
      owner,
      {
        ...change(t, {}),
        action: "edit",
        title: "Read",
        description: "Notes",
        priority: 7,
        checklist: [
          { id: crypto.randomUUID(), title: "Checked step", checked: true },
        ],
        labels: [{ name: "Focus", color: "#123456" }],
      },
      "change_task",
    );
    await organize(change(a, { title: "Office" }));
    await organize(change(b, { before: a }));
    await organize(change(m, { before: l, title: "Soon" }));
    await organize(change(u, { parent: l, before: t }));
    const before = await db.rpc(owner);
    for (const parent of [a, crypto.randomUUID()]) {
      await expect(
        organize(change(t, { revision: 2, parent })),
      ).rejects.toThrow();
      expect(await db.rpc(owner)).toEqual(before);
    }
    await expect(
      organize(change(t, { revision: 2, parent: n, before: u })),
    ).rejects.toThrow();
    expect(await db.rpc(owner)).toEqual(before);
    const move = change(t, { revision: 2, parent: n });
    const saved = await organize(move);
    expect(await organize(move)).toEqual(saved);
    await expect(organize({ ...move, parent: m })).rejects.toThrow();
    await expect(organize(change(t, { parent: l }))).rejects.toThrow(
      /Conflict/,
    );
    for (const user of [foreign, null])
      await expect(organize(change(t, { parent: l }), user)).rejects.toThrow();
    const items = (await db.rpc(owner)) as Item[];
    expect(items.filter((i) => i.kind === "board").map((i) => i.id)).toEqual([
      b,
      a,
    ]);
    expect(items.filter((i) => i.parent_id === a).map((i) => i.id)).toEqual([
      m,
      l,
    ]);
    expect(items.filter((i) => i.parent_id === l).map((i) => i.id)).toEqual([
      u,
    ]);
    expect(items.filter((i) => i.parent_id === n).map((i) => i.id)).toEqual([
      v,
      t,
    ]);
    expect(await db.rpc(owner, { id: t }, "task_details")).toMatchObject({
      id: t,
      description: "Notes",
      priority: 7,
      checklist: [{ title: "Checked step", checked: true }],
      labels: [{ name: "Focus" }],
    });
    const last = await add("ordinary", "New", n);
    expect(
      ((await db.rpc(owner)) as Item[])
        .filter((i) => i.parent_id === n)
        .map((i) => i.id),
    ).toEqual([v, t, last]);
  } finally {
    await db.close();
  }
});
