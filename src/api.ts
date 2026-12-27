import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
function init() {
  if (!url || !key?.startsWith("sb_publishable_")) return null;
  try {
    return createClient(url, key);
  } catch {
    return null;
  }
}
export const api = init();
type Item = {
  kind: "board" | "regular" | "ordinary";
  id: string;
  parent_id: string | null;
  title: string;
  description?: string;
  priority?: number;
  revision: number;
  list_type?: "regular" | "daily";
  allowance?: number;
  boundary?: "wrap" | "finish-cycle";
  recurrence?: "mandatory" | "rotational" | null;
  deadline?: string | null;
  due_time?: string | null;
  scheduled_date?: string | null;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  occurrence_id?: string;
  occurrence_date?: string;
  completion?: null | { id: string; title: string };
  skipped?: boolean;
  missed?: boolean;
  checklist?: Check[];
  labels?: Label[];
};
export type { Item };
export async function rpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } =
    name === "planner" &&
    ["ensure", "refresh"].includes(
      (args?.input as { action?: string })?.action ?? "",
    )
      ? await api!.functions.invoke("planner", { body: args })
      : await api!.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export type Label = { name: string; color: string; revision?: number };
export type Check = { id: string; title: string; checked: boolean };
export type TaskDetails = Item & {
  description: string;
  priority: number;
  checklist: Check[];
  revision: number;
  labels: Label[];
  available_labels: Label[];
  completion: null | { id: string; title: string };
};
