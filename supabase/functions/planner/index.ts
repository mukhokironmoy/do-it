import { createClient } from "@supabase/supabase-js";
import {
  ensureAutomatic,
  type RotationSnapshot,
} from "../_shared/horizontal.ts";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
};
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: {
        headers: { Authorization: request.headers.get("Authorization") ?? "" },
      },
    });
    const {
      data: { user: identity },
      error,
    } = await user.auth.getUser();
    if (error || !identity)
      return Response.json(
        { message: "Unauthorized" },
        { status: 401, headers },
      );
    const { input } = await request.json();
    const call = async <T>(
      client: typeof user,
      name: string,
      args: Record<string, unknown>,
    ): Promise<T> => {
      const { data, error } = await client.rpc(name, args);
      if (error) throw error;
      return data as T;
    };
    const state = await call<{
      today: string;
      plan: { local_date: string } | null;
    }>(user, "planner", { input });
    if (
      !["ensure", "refresh"].includes(input.action) ||
      !state.plan ||
      state.plan.local_date !== state.today
    )
      return Response.json(state, { headers });
    const server = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const rotation = <T>(input: Record<string, unknown>) =>
      call<T>(server, "rotation", { actor: identity.id, input });
    const saved = await ensureAutomatic(
      input,
      () => rotation<RotationSnapshot | null>({ action: "snapshot" }),
      (revision, selections) =>
        rotation<boolean>({ action: "commit", revision, selections }),
      () =>
        call(user, "planner", { input: { action: "read", date: state.today } }),
    );
    return Response.json(saved, { headers });
  } catch (error) {
    return Response.json(
      {
        message:
          error instanceof Error
            ? error.message
            : String((error as { message?: string }).message ?? error),
      },
      { status: 400, headers },
    );
  }
});
