import {
  ensureAutomatic,
  type RotationSnapshot,
  type Selection,
} from "./horizontal.ts";

// Both authenticated and scheduled transports use this recovery operation.
export async function runPlanner(
  input: Record<string, unknown>,
  call: (input: Record<string, unknown>) => Promise<unknown>,
  snapshot: () => Promise<RotationSnapshot | null>,
  commit: (revision: number, selections: Selection[]) => Promise<boolean>,
) {
  const state = await call(input);
  if (!["ensure", "refresh"].includes(String(input.action))) return state;
  const current = state as {
    today: string;
    plan: { local_date: string } | null;
  };
  const today =
    input.action === "ensure"
      ? ((await call({ action: "read" })) as typeof current)
      : current;
  if (!today.plan || today.plan.local_date !== today.today) return state;
  return ensureAutomatic(input, snapshot, commit, () =>
    call({ action: "read", date: input.date ?? today.today }),
  );
}
