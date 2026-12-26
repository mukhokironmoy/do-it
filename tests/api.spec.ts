import { test, expect } from "@playwright/test";
import { database, owner, foreign } from "./database";
test("capture is private, ordered and safe to replay", async () => {
  const db = await database();
  try {
    const board = {
      request_id: crypto.randomUUID(),
      item_kind: "board",
      parent: null,
      title: "Work",
    };
    const list = {
      ...board,
      request_id: crypto.randomUUID(),
      item_kind: "regular",
      parent: board.request_id,
      title: "Inbox",
    };
    const task = {
      ...list,
      request_id: crypto.randomUUID(),
      item_kind: "ordinary",
      parent: list.request_id,
      title: "Read",
    };
    for (const item of [board, list, task]) await db.rpc(owner, item);
    for (const user of [null, foreign]) {
      await expect(db.rpc(user)).rejects.toThrow();
      for (const item of [board, list, task])
        await expect(
          db.rpc(user, { ...item, request_id: crypto.randomUUID() }),
        ).rejects.toThrow();
    }
    await expect(
      db.rpc(owner, {
        ...task,
        parent: board.request_id,
        request_id: crypto.randomUUID(),
      }),
    ).rejects.toThrow();
    await expect(
      db.rpc(owner, { ...task, title: "Changed" }),
    ).rejects.toThrow();
    const next = { ...task, request_id: crypto.randomUUID(), title: "Write" };
    await db.rpc(owner, next);
    await db.rpc(owner, task);
    expect(await db.rpc(owner)).toMatchObject(
      [board, list, task, next].map(({ request_id, title }) => ({
        id: request_id,
        title,
      })),
    );
  } finally {
    await db.close();
  }
});
