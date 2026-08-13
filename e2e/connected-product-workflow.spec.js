import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("tradeos_workspace_mode", "demo"));
});

test("dashboard priority cards preserve destination filters", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: /Move orders to delivery/ }).click();
  await expect(page.getByRole("combobox", { name: "Order status" })).toHaveValue("Open");

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: /Replenish low stock/ }).click();
  await expect(page.getByRole("combobox", { name: "Stock status" })).toHaveValue("Low stock");
  await expect(page.getByText("Showing 1 of 4 products")).toBeVisible();
  await expect(page.locator(".record-card strong").filter({ hasText: "Scrap rubber" })).toBeVisible();

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: /Resolve message failures/ }).click();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("Needs attention");
  await expect(page.getByText("Review failed recipients before retrying.")).toHaveCount(2);
});

test("dashboard context connects payment reminders and persisted fulfilment", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Your priorities" })).toBeVisible();
  await page.getByRole("button", { name: /Collect overdue payments/ }).click();
  await expect(page.getByRole("combobox", { name: "Status" })).toHaveValue("Overdue");
  await expect(page.getByRole("row", { name: /Malabar Tyre Works/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Prime Latex Industries/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Create reminder" }).click();
  await expect(page.getByRole("heading", { name: "Payment reminder" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Customer" })).toHaveValue("c2");
  await expect(page.getByRole("combobox", { name: "Channel" })).toHaveValue("SMS");
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/₹2,89,400/);
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/SO-1049/);
  await page.getByRole("button", { name: "Queue SMS" }).click();
  await expect(page.locator(".ds-toast-region").getByText("SMS message queued")).toBeVisible();
  await expect(page.getByText("SMS to Malabar Tyre Works")).toBeVisible();

  await page.getByRole("button", { name: "Operations", exact: true }).click();
  await page.getByRole("combobox", { name: "Order status" }).selectOption("Packed");
  await page.getByRole("row", { name: /SO-1049/ }).getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("dialog", { name: "SO-1049" })).toContainText("Packed");
  await page.getByRole("button", { name: "Move to Dispatched" }).click();
  await expect(page.getByRole("button", { name: "Move to Delivered" })).toBeVisible();

  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("combobox", { name: "Order status" }).selectOption("Dispatched");
  await expect(page.getByRole("row", { name: /SO-1049/ })).toBeVisible();
});

test("mobile order review stays usable without horizontal page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Operations", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open navigation" })).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("combobox", { name: "Order status" }).selectOption("Delayed");
  await page.getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("dialog", { name: "SO-1050" })).toBeVisible();
  await expect(page.locator(".fulfilment-progress li")).toHaveCount(5);
  const dimensions = await page.evaluate(() => ({ clientWidth: document.body.clientWidth, scrollWidth: document.body.scrollWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
});
