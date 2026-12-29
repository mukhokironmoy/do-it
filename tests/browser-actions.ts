import { expect, type Page } from "@playwright/test";

export async function revealOrganization(
  page: Page,
  title: string,
  touch = false,
) {
  const settings = page.getByRole("button", {
    name: "Organize " + title,
    exact: true,
  });
  const actions = page.getByRole("button", {
    name: "Task actions for " + title,
    exact: true,
  });
  await expect(settings.or(actions).first()).toBeVisible();
  if (!(await settings.isVisible())) {
    if (touch) await actions.tap();
    else await actions.click();
  }
}

export async function addExisting(
  page: Page,
  block: string,
  list: string,
  task: string,
) {
  await page
    .getByRole("button", { name: `Add Task to ${block}`, exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: `Add Task to ${block}`,
    exact: true,
  });
  await dialog
    .getByLabel("Source List", { exact: true })
    .selectOption({ label: list });
  await dialog
    .getByLabel("Existing Task", { exact: true })
    .selectOption({ label: task });
  await dialog
    .getByRole("button", { name: "Add to Block", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
}

export async function planAction(page: Page, title: string, action: string) {
  if (action === `Postpone ${title} until Tomorrow`) {
    await planAction(page, title, `Postpone ${title}`);
    await page
      .getByRole("dialog", { name: `Postpone ${title}`, exact: true })
      .getByRole("button", { name: action, exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: `Postpone ${title}`, exact: true }),
    ).toHaveCount(0);
    return;
  }
  await page
    .getByRole("button", { name: `Task actions for ${title}`, exact: true })
    .click();
  const command = page
    .getByRole("dialog", { name: `Task actions for ${title}`, exact: true })
    .getByRole("button", { name: action, exact: true });
  await expect(command).toBeVisible();
  await command.click();
}

export async function openOverview(page: Page) {
  if (page.viewportSize()!.width < 1024) {
    if (
      !(await page
        .getByRole("dialog", { name: "Daily Overview", exact: true })
        .isVisible())
    )
      await page.getByRole("button", { name: /^Overview ·/ }).click();
  }
}

export async function closeOverview(page: Page) {
  const dialog = page.getByRole("dialog", {
    name: "Daily Overview",
    exact: true,
  });
  if (await dialog.isVisible())
    await dialog
      .getByRole("button", { name: "Close overview", exact: true })
      .click();
}
