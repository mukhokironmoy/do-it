import type { Page } from "@playwright/test";
import { owner, type database } from "./database";

// Emulate only Auth and HTTP; every application operation reaches PostgreSQL.
export async function connectBrowser(
  page: Page,
  db: Awaited<ReturnType<typeof database>>,
) {
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const req = route.request();
    const name = new URL(req.url()).pathname.split("/").pop()!;
    if (name === "token")
      return route.fulfill({
        json: {
          access_token: "test",
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user: { id: owner },
        },
      });
    if (name === "logout") return route.fulfill({ status: 204 });
    try {
      const json = await db.rpc(
        req.headers().authorization === "Bearer test" ? owner : null,
        name === "workspace"
          ? undefined
          : name === "capture"
            ? req.postDataJSON()
            : req.postDataJSON().input,
        name === "workspace" || name === "capture" ? undefined : name,
      );
      await route.fulfill({ json });
    } catch (error) {
      await route.fulfill({
        status: 400,
        json: { message: String(error) },
      });
    }
  });
}
