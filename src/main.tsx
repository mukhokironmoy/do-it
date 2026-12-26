import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Routes, Route } from "react-router";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { api, rpc, type Item } from "./api";
import { Boards } from "./Boards";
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
      if (!credentials) sessionStorage.removeItem("drafts:" + user);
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
function Workspace({
  user,
  signOut,
  busy,
  error,
}: {
  user: string;
  signOut: () => void;
  busy: boolean;
  error: string;
}) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Shell {...{ user, signOut, busy, error }} />
    </QueryClientProvider>
  );
}
function Shell({
  user,
  signOut,
  busy,
  error,
}: {
  user: string;
  signOut: () => void;
  busy: boolean;
  error: string;
}) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["workspace"],
    queryFn: () => rpc<Item[]>("workspace"),
    retry: 1,
  });
  return (
    <>
      <header className="flex flex-wrap items-center gap-4 bg-white px-[5vw] py-4">
        <strong>◈ DO IT</strong>
        <button
          className="sm:hidden"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Menu
        </button>
        <nav
          onClick={() => setOpen(false)}
          className={
            "order-last w-full sm:order-none sm:flex sm:w-auto " +
            (open ? "flex" : "hidden")
          }
        >
          <NavLink to="/">Daily Tasks</NavLink>
          <NavLink to="/boards">Boards</NavLink>
        </nav>
        <button className="ml-auto secondary" disabled={busy} onClick={signOut}>
          Sign out
        </button>
      </header>
      <main className="px-[5vw] py-8">
        {error && <p role="alert">{error}</p>}
        {query.isPending && <p role="status">Loading workspace…</p>}
        {query.isError && (
          <p role="alert">
            Could not load workspace. Check access and connection.{" "}
            <button onClick={() => query.refetch()}>Retry</button>
          </p>
        )}
        {query.data && (
          <Routes>
            <Route
              path="/boards"
              element={<Boards user={user} items={query.data} />}
            />
            <Route
              path="*"
              element={
                <>
                  <h1>Daily Tasks</h1>
                  <section className="panel max-w-xl">
                    <h2>Nothing planned for today</h2>
                    <p className="my-4">
                      Collect tasks in a list on your Boards. They’ll stay there
                      until you plan them.
                    </p>
                    <NavLink to="/boards">Open Boards →</NavLink>
                  </section>
                </>
              }
            />
          </Routes>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
