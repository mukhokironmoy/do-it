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
