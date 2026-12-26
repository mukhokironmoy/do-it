import { createServer } from "vite";
export default async function setup() {
  if (!process.env.LIVE) {
    process.env.VITE_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  }
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5175, strictPort: true },
  });
  await server.listen();
  return () => server.close();
}
