import { expect, test, type Page } from "@playwright/test";
import { database, owner } from "./database";
import { connectBrowser } from "./browser-transport";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

test.skip(
  !!process.env.LIVE,
  "Uses the isolated migrated database and test Auth",
);

async function signIn(page: Page, path = "/") {
  await page.goto(path);
  await page.getByLabel("Email", { exact: true }).fill("owner@example.org");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("main")).toBeVisible();
}

const preferenceKey = "do-it:preferences:v1:" + owner;

async function capture(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const path = process.env.CAPTURE_UIUX
    ? resolve(".scratch/release-1-uiux/evidence/ticket-01", name + ".png")
    : test.info().outputPath(name + ".png");
  await mkdir(dirname(path), { recursive: true });
  await page.screenshot({ path, animations: "disabled" });
  await test.info().attach(name, { path, contentType: "image/png" });
}

// WCAG relative luminance, evaluated against rendered foreground/background.
function contrast(foreground: string, background: string) {
  const luminance = (colour: string) => {
    const channels = colour
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map(Number)
      .map((channel) => {
        const value = channel / 255;
        return value <= 0.04045
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const values = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("appearance controls persist, meet text contrast and follow System changes only in System mode", async ({
  page,
}) => {
  const db = await database();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      requestAnimationFrame(function firstAppearanceFrame() {
        const surface = document.querySelector(".appearance");
        if (surface)
          document.documentElement.dataset.firstAppearanceBackground =
            getComputedStyle(surface).backgroundColor;
        else requestAnimationFrame(firstAppearanceFrame);
      });
    });
    await connectBrowser(page, db);
    await signIn(page, "/settings");
    const theme = page.getByRole("combobox", { name: "Theme", exact: true });
    const surface = page
      .getByRole("heading", { name: "Appearance" })
      .locator("..");
    await expect(theme).toHaveValue("system");
    await expect(surface).toHaveCSS("background-color", "rgb(34, 36, 41)");
    for (const mode of ["light", "dark"]) {
      await theme.selectOption(mode);
      for (const accent of ["Blue", "Green", "Purple"]) {
        await page
          .getByRole("button", { name: new RegExp("^" + accent) })
          .click();
        await page.reload();
        await expect(theme).toHaveValue(mode);
        await expect(
          page.getByRole("button", { name: new RegExp("^" + accent) }),
        ).toHaveAttribute("aria-pressed", "true");
        await expect(surface).toHaveCSS(
          "background-color",
          mode === "light" ? "rgb(255, 255, 255)" : "rgb(34, 36, 41)",
        );
        await expect(page.locator("html")).toHaveAttribute(
          "data-first-appearance-background",
          mode === "light" ? "rgb(255, 255, 255)" : "rgb(34, 36, 41)",
        );
        const colours = await page
          .getByRole("link", { name: "Settings", exact: true })
          .evaluate((element) => {
            const style = getComputedStyle(element);
            return { text: style.color, background: style.backgroundColor };
          });
        expect(
          contrast(colours.text, colours.background),
        ).toBeGreaterThanOrEqual(4.5);
        expect(colours.background).toBe(
          {
            Blue: "rgb(80, 110, 175)",
            Green: "rgb(63, 117, 97)",
            Purple: "rgb(118, 96, 171)",
          }[accent],
        );
        const body = await surface.evaluate((element) => ({
          text: getComputedStyle(element).color,
          background: getComputedStyle(element).backgroundColor,
        }));
        expect(contrast(body.text, body.background)).toBeGreaterThanOrEqual(
          4.5,
        );
        const muted = await surface
          .locator("p")
          .evaluate((element) => getComputedStyle(element).color);
        expect(contrast(muted, body.background)).toBeGreaterThanOrEqual(4.5);
        await capture(page, `appearance-${mode}-${accent.toLowerCase()}`);
      }
    }
    await theme.selectOption("light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(surface).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await theme.selectOption("system");
    await expect(surface).toHaveCSS("background-color", "rgb(34, 36, 41)");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(surface).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await theme.focus();
    await expect(theme).toHaveCSS("outline-style", "solid");
    await expect(theme).toHaveCSS("outline-width", "2px");
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check("14px Inter"))).toBe(
      true,
    );
  } finally {
    await db.close();
  }
});

test("malformed or foreign preferences fall back safely and stored widths are clamped", async ({
  page,
}) => {
  const db = await database();
  try {
    await page.emulateMedia({ colorScheme: "light" });
    await connectBrowser(page, db);
    await signIn(page, "/settings");
    const theme = page.getByRole("combobox", { name: "Theme", exact: true });
    // Unrelated account preferences must not affect this authenticated owner.
    await page.evaluate(() =>
      localStorage.setItem(
        "do-it:preferences:v1:other-owner",
        JSON.stringify({ version: 1, theme: "dark", accent: "purple" }),
      ),
    );
    await page.reload();
    await expect(theme).toHaveValue("system");
    await expect(page.getByRole("button", { name: /^Blue/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    for (const raw of [
      "{broken",
      "null",
      "[]",
      '{"version":99,"theme":"dark"}',
      '{"version":1,"theme":"unrecognised","accent":"red","collapsed":"true"}',
    ]) {
      await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), {
        key: preferenceKey,
        raw,
      });
      await page.reload();
      await expect(theme).toHaveValue("system");
      await expect(page.getByRole("button", { name: /^Blue/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(
        page.getByRole("button", { name: "Collapse sidebar", exact: true }),
      ).toBeVisible();
    }
    await page.evaluate(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            listWidths: { small: -100, large: 9999, invalid: "wide" },
            overviewWidth: 9999,
            sections: { schedule: false, invalid: "yes" },
            layout: "invalid",
          }),
        ),
      preferenceKey,
    );
    await page.reload();
    await theme.selectOption("light");
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!),
      preferenceKey,
    );
    expect(saved).toMatchObject({
      version: 1,
      theme: "light",
      accent: "blue",
      listWidths: { small: 220, large: 480, invalid: 280 },
      overviewWidth: 480,
      sections: { schedule: false },
      layout: "vertical",
    });
    expect(saved.sections).not.toHaveProperty("invalid");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await signIn(page, "/settings");
    await expect(theme).toHaveValue("light");
  } finally {
    await db.close();
  }
});

test("workspace retry and local sign-out errors preserve private route protection", async ({
  page,
}) => {
  const db = await database();
  try {
    await connectBrowser(page, db);
    let workspaceFails = true;
    let signOutFails = true;
    await page.route("**/rest/v1/rpc/workspace", (route) =>
      workspaceFails
        ? route.fulfill({
            status: 503,
            json: { message: "Temporary workspace failure" },
          })
        : route.fallback(),
    );
    await page.route("**/auth/v1/logout*", (route) =>
      signOutFails
        ? route.fulfill({
            status: 503,
            json: { message: "Temporary sign-out failure" },
          })
        : route.fallback(),
    );
    await signIn(page);
    await expect(page.getByRole("status")).toContainText("Loading workspace");
    await expect(page.getByRole("alert")).toContainText(
      "Could not load workspace",
    );
    workspaceFails = false;
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Daily Tasks", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("Sign out failed");
    // The installed Supabase client removes the local session before attempting
    // server revocation, including when that request fails. Preserve that contract.
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Settings", exact: true }),
    ).toHaveCount(0);
    signOutFails = false;
    await signIn(page, "/settings");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  } finally {
    await db.close();
  }
});

test("unavailable preference storage keeps Settings usable and reports unsaved preferences", async ({
  page,
}) => {
  const db = await database();
  try {
    await page.emulateMedia({ colorScheme: "light" });
    await page.addInitScript(() => {
      const get = Storage.prototype.getItem;
      const set = Storage.prototype.setItem;
      Storage.prototype.getItem = function (key) {
        if (key.startsWith("do-it:preferences:"))
          throw new DOMException("Blocked preference storage", "SecurityError");
        return get.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("do-it:preferences:"))
          throw new DOMException(
            "Blocked preference storage",
            "QuotaExceededError",
          );
        set.call(this, key, value);
      };
    });
    await connectBrowser(page, db);
    await signIn(page, "/settings");
    const theme = page.getByRole("combobox", { name: "Theme", exact: true });
    await expect(theme).toHaveValue("system");
    await theme.selectOption("dark");
    await expect(page.getByRole("alert")).toContainText(
      "Preferences could not be saved",
    );
    await expect(page.locator(".appearance")).toHaveCSS(
      "background-color",
      "rgb(34, 36, 41)",
    );
    await page.reload();
    await expect(theme).toHaveValue("system");
    await expect(page.locator(".appearance")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
  } finally {
    await db.close();
  }
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
]) {
  test.describe(`Shell ${viewport.width}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 1024 });
    test("routes, board shortcuts, collapse and themes remain reachable without body overflow", async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const db = await database();
      const create = async (
        kind: string,
        title: string,
        parent: string | null = null,
      ) =>
        (await db.rpc(owner, {
          request_id: crypto.randomUUID(),
          item_kind: kind,
          parent,
          title,
        })) as { id: string };
      try {
        const work = await create("board", "Work");
        const personal = await create(
          "board",
          "Personal projects and long-term responsibilities",
        );
        for (let index = 1; index <= 12; index++)
          await create("board", "Reference area " + index);
        for (const title of ["Reading and research", "Writing"]) {
          const list = await create("regular", title, work.id);
          for (const task of [
            "Review release notes",
            "Prepare a longer task title that wraps cleanly in the available workspace",
            "Draft next steps",
            "Follow up",
          ])
            await create("ordinary", task, list.id);
        }
        await connectBrowser(page, db);
        await signIn(page);
        const nav = async () => {
          if (viewport.width < 768) {
            await page.getByRole("button", { name: "More", exact: true }).tap();
            return page.getByRole("navigation", {
              name: "Drawer navigation",
              exact: true,
            });
          }
          return page.getByRole("navigation", {
            name: "Workspace navigation",
            exact: true,
          });
        };
        const noBodyOverflow = async () => {
          await expect(page.locator("body")).toHaveJSProperty(
            "scrollWidth",
            viewport.width,
          );
          await expect(page.locator("body")).toHaveJSProperty(
            "scrollHeight",
            viewport.height,
          );
        };
        await expect(
          page.getByRole("heading", { name: "Daily Tasks", exact: true }),
        ).toBeVisible();
        await expect(
          (await nav()).getByRole("link", { name: "Daily Tasks", exact: true }),
        ).toHaveAttribute("aria-current", "page");
        if (viewport.width < 768) await page.keyboard.press("Escape");
        for (const mode of ["light", "dark"]) {
          await (
            await nav()
          )
            .getByRole("link", { name: "Settings", exact: true })
            .click();
          await page
            .getByRole("combobox", { name: "Theme", exact: true })
            .selectOption(mode);
          await capture(page, `${viewport.width}-${mode}-settings`);
          await noBodyOverflow();
          await (
            await nav()
          )
            .getByRole("link", { name: "Daily Tasks", exact: true })
            .click();
          await expect(
            page.getByRole("heading", { name: "Daily Tasks", exact: true }),
          ).toBeVisible();
          await capture(page, `${viewport.width}-${mode}-today`);
          await noBodyOverflow();
          await (
            await nav()
          )
            .getByRole("link", { name: "Work", exact: true })
            .click();
          await expect(page).toHaveURL(
            new RegExp("/boards\\?board=" + work.id),
          );
          await expect(
            page.getByRole("heading", { name: "Work", exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole("button", {
              name: "Review release notes",
              exact: true,
            }),
          ).toHaveCount(2);
          await page.reload();
          await expect(
            page.getByRole("heading", { name: "Work", exact: true }),
          ).toBeVisible();
          await expect(page).toHaveURL(
            new RegExp("/boards\\?board=" + work.id),
          );
          await noBodyOverflow();
          await capture(page, `${viewport.width}-${mode}-boards`);
          if (viewport.width >= 1024) {
            await page
              .getByRole("button", { name: "Collapse sidebar", exact: true })
              .click();
            await expect(page.locator(".sidebar")).toHaveCSS("width", "56px");
            const shortcut = (await nav()).getByRole("link", {
              name: "Work",
              exact: true,
            });
            await expect(shortcut).toHaveAttribute("aria-current", "page");
            await shortcut.focus();
            await page.keyboard.press("Enter");
            await page.reload();
            await expect(
              page.getByRole("button", { name: "Expand sidebar", exact: true }),
            ).toBeVisible();
            await capture(page, `${viewport.width}-${mode}-collapsed`);
            await noBodyOverflow();
            await page
              .getByRole("button", { name: "Expand sidebar", exact: true })
              .click();
            await expect(page.locator(".sidebar")).toHaveCSS("width", "240px");
          } else {
            await page.getByRole("button", { name: "Menu", exact: true }).tap();
            await capture(page, `${viewport.width}-${mode}-drawer`);
            const drawer = page.getByRole("dialog", {
              name: "Navigation",
              exact: true,
            });
            await expect(
              drawer.getByRole("button", { name: "Sign out", exact: true }),
            ).toBeInViewport();
            await page.keyboard.press("Escape");
            if (viewport.width >= 768)
              await expect(page.locator(".sidebar")).toHaveCSS("width", "56px");
          }
        }
        await (
          await nav()
        )
          .getByRole("link", {
            name: "Personal projects and long-term responsibilities",
            exact: true,
          })
          .click();
        await expect(page).toHaveURL(new RegExp("board=" + personal.id));
        await expect(
          page.getByRole("heading", {
            name: "Personal projects and long-term responsibilities",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", {
            name: "Review release notes",
            exact: true,
          }),
        ).toHaveCount(0);
        await page.goto("/boards?board=deleted-or-invalid");
        await expect(
          page.getByRole("heading", { name: "Work", exact: true }),
        ).toBeVisible();
        await expect(
          (await nav()).getByRole("link", { name: "Work", exact: true }),
        ).toHaveAttribute("aria-current", "page");
        if (viewport.width < 768) await page.keyboard.press("Escape");
        await (
          await nav()
        )
          .getByRole("link", { name: "New Board", exact: true })
          .click();
        await expect(
          page.getByLabel("Board name", { exact: true }),
        ).toBeFocused();
        await page
          .getByRole("button", { name: "Review release notes", exact: true })
          .first()
          .click();
        const dialog = page.getByRole("dialog", {
          name: "Task details",
          exact: true,
        });
        await expect(dialog).toBeVisible();
        await expect(page.locator("dialog:modal")).toHaveCount(1);
        await expect(
          page.getByRole("dialog", { name: "Navigation", exact: true }),
        ).toHaveCount(0);
        const title = dialog.getByRole("textbox", {
          name: "Title",
          exact: true,
        });
        await title.focus();
        await page.keyboard.press("Shift+Tab");
        await expect(
          dialog.getByRole("button", { name: "Close", exact: true }),
        ).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(title).toBeFocused();
        await capture(page, `${viewport.width}-dark-task-dialog`);
        await dialog
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(
          page
            .getByRole("button", { name: "Review release notes", exact: true })
            .first(),
        ).toBeFocused();
        const navigation = await nav();
        for (const name of [
          "Calendar",
          "Habit Streaks",
          "Completed Tasks",
          "Command palette",
        ])
          await expect(
            navigation.getByRole("link", { name, exact: true }),
          ).toHaveCount(0);
        await navigation
          .getByRole("button", { name: "Sign out", exact: true })
          .click();
        await expect(
          page.getByLabel("Password", { exact: true }),
        ).toBeVisible();
        await page.reload();
        await expect(
          page.getByLabel("Password", { exact: true }),
        ).toBeVisible();
      } finally {
        await db.close();
      }
    });
  });
}

test.describe("Mobile overlays", () => {
  test.use({ hasTouch: true });
  test("organization and deletion dialogs contain focus and cancel without changes", async ({
    page,
  }) => {
    const db = await database();
    try {
      await db.rpc(owner, {
        request_id: crypto.randomUUID(),
        item_kind: "board",
        parent: null,
        title: "Work",
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await connectBrowser(page, db);
      await signIn(page, "/boards");
      const organize = page.getByRole("button", {
        name: "Organize Work",
        exact: true,
      });
      await organize.focus();
      await page.keyboard.press("Enter");
      const editor = page.getByRole("dialog", {
        name: "Organize Work",
        exact: true,
      });
      const name = editor.getByRole("textbox", { name: "Name", exact: true });
      await name.fill("Unsaved name");
      await page.keyboard.press("Shift+Tab");
      await expect(
        editor.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(name).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(editor).toHaveCount(0);
      await expect(organize).toBeFocused();
      await expect(
        page.getByRole("heading", { name: "Work", exact: true }),
      ).toBeVisible();
      const remove = page.getByRole("button", {
        name: "Delete Work",
        exact: true,
      });
      await page
        .getByRole("button", { name: "Organize Work", exact: true })
        .tap();
      await remove.tap();
      const confirmation = page.getByRole("dialog", {
        name: "Delete Work",
        exact: true,
      });
      const confirm = confirmation.getByRole("button", {
        name: "Confirm permanent deletion",
        exact: true,
      });
      await confirm.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(
        confirmation.getByRole("button", {
          name: "Cancel deletion",
          exact: true,
        }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(confirmation).toHaveCount(0);
      await expect(organize).toBeFocused();
      await expect(
        page.getByRole("heading", { name: "Work", exact: true }),
      ).toBeVisible();
      await expect(page.locator("dialog:modal")).toHaveCount(0);
    } finally {
      await db.close();
    }
  });
  test("mobile navigation contains focus, dismisses and returns to its trigger", async ({
    page,
  }) => {
    const db = await database();
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await connectBrowser(page, db);
      await signIn(page);
      const more = page.getByRole("button", { name: "More", exact: true });
      const drawer = page.getByRole("dialog", {
        name: "Navigation",
        exact: true,
      });
      const close = drawer.getByRole("button", { name: "Close navigation" });
      await more.tap();
      await expect(close).toBeFocused();
      await expect(page.locator("dialog:modal")).toHaveCount(1);
      await page.keyboard.press("Shift+Tab");
      await expect(
        drawer.getByRole("button", { name: "Sign out" }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await page.locator(".workspace-header button").focus();
      await expect(close).toBeFocused();
      for (const control of [
        close,
        ...(await drawer.getByRole("link").all()),
      ]) {
        const box = (await control.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await page.keyboard.press("Escape");
      await expect(drawer).toHaveCount(0);
      await expect(more).toBeFocused();
      await more.tap();
      await close.tap();
      await expect(more).toBeFocused();
      await more.tap();
      await page.touchscreen.tap(385, 120);
      await expect(drawer).toHaveCount(0);
      await expect(more).toBeFocused();
      const menu = page.getByRole("button", { name: "Menu", exact: true });
      await menu.tap();
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await more.tap();
      await drawer.getByRole("link", { name: "Settings", exact: true }).tap();
      await expect(
        page.getByRole("heading", { name: "Settings", exact: true }),
      ).toBeVisible();
      await expect(drawer).toHaveCount(0);
      await expect(page.locator("dialog:modal")).toHaveCount(0);
      await expect(page.locator(".workspace-frame")).not.toHaveAttribute(
        "inert",
      );
    } finally {
      await db.close();
    }
  });
});
