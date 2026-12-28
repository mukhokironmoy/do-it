import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { api, rpc, type Item } from "./api";
import { Boards } from "./Boards";
import { DailyTasks } from "./DailyTasks";
import { ApplicationShell } from "./Shell";
import "./style.css";

function App() {
  const [user, setUser] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const listener = api?.auth.onAuthStateChange((_, session) =>
      setUser(session?.user.id ?? null),
    );
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  async function authenticate(credentials?: {
    email: string;
    password: string;
  }) {
    setBusy(true);
    setError("");
    try {
      const result = credentials
        ? await api!.auth.signInWithPassword(credentials)
        : await api!.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      if (!credentials) {
        sessionStorage.removeItem("drafts:" + user);
        sessionStorage.removeItem("completion-feedback:" + user);
        for (const key of Object.keys(sessionStorage))
          if (key.startsWith("task-draft:" + user + ":"))
            sessionStorage.removeItem(key);
      }
    } catch {
      setError(
        credentials
          ? "Sign in failed. Check your details and connection."
          : "Sign out failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!api)
    return <p role="alert">Configure the Supabase URL and publishable key.</p>;
  if (user === undefined) return <p role="status">Checking session…</p>;
  return user ? (
    <Workspace
      key={user}
      user={user}
      signOut={() => authenticate()}
      busy={busy}
      error={error}
    />
  ) : (
    <main className="panel mx-auto mt-24 max-w-sm">
      <strong>◈ DO IT</strong>
      <h1>Welcome back</h1>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void authenticate({
            email: String(form.get("email")),
            password: String(form.get("password")),
          });
        }}
      >
        <label>
          Email
          <input type="email" autoComplete="username" required name="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            name="password"
          />
        </label>
        <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
type WorkspaceProps = {
  user: string;
  signOut: () => void;
  busy: boolean;
  error: string;
};
function Workspace(props: WorkspaceProps) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Shell {...props} />
    </QueryClientProvider>
  );
}
function Shell({ user, signOut, busy, error }: WorkspaceProps) {
  const query = useQuery({
    queryKey: ["workspace"],
    queryFn: () => rpc<Item[]>("workspace"),
    retry: 1,
  });
  return (
    <ApplicationShell
      owner={user}
      items={query.data ?? []}
      signOut={signOut}
      busy={busy}
      feedback={
        <>
          {error && <p role="alert">{error}</p>}
          {query.isPending && <p role="status">Loading workspace…</p>}
          {query.isError && (
            <p role="alert">
              Could not load workspace. Check access and connection.{" "}
              <button onClick={() => query.refetch()}>Retry</button>
            </p>
          )}
        </>
      }
    >
      {query.data && (
        <Routes>
          <Route
            path="/boards"
            element={<Boards user={user} items={query.data} />}
          />
          <Route path="*" element={<DailyTasks items={query.data} />} />
        </Routes>
      )}
    </ApplicationShell>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
