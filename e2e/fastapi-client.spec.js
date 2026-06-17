const { test, expect } = require("@playwright/test");

test("FastAPI client login, usage, customer create, and logout", async ({ page }) => {
  const unique = Date.now().toString(36);
  const numeric = String(Date.now()).slice(-9);
  const customerName = `Playwright Customer ${unique}`;
  const customerEmail = `playwright-${unique}@example.com`;
  const customerPhone = `9${numeric}`;

  await page.addInitScript(() => {
    window.localStorage.setItem("tradeos_fastapi_base", "http://127.0.0.1:8010");
  });

  await page.goto("/fastapi.html");

  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
  await page.getByRole("button", { name: "Create demo account" }).click();

  await expect(page.locator("#fastapiTitle")).toContainText("Kerala Rubber Mart");
  await expect(page.locator("#apiStatus")).toContainText("Kerala Rubber Mart");
  await expect(page.getByRole("heading", { name: "Plan usage" })).toBeVisible();
  await expect(page.getByText(/customers/i).first()).toBeVisible();

  await page.getByRole("button", { name: "Customers", exact: true }).click();
  await expect(page.locator("#fastapiTitle")).toHaveText("Customers");

  await page.locator("#customerName").fill(customerName);
  await page.locator("#customerPhone").fill(customerPhone);
  await page.locator("#customerEmail").fill(customerEmail);
  await page.locator("#customerLocation").fill("Kottayam");
  const createResponsePromise = page.waitForResponse((response) => response.url().endsWith("/customers") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Add customer" }).click();
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);

  await page.reload();
  await expect(page.locator("#fastapiTitle")).toContainText("Kerala Rubber Mart");
  await page.getByRole("button", { name: "Customers", exact: true }).click();
  await expect(page.getByRole("row", { name: new RegExp(customerName) })).toBeVisible();

  const hasStoredAuthToken = await page.evaluate(() => window.localStorage.getItem("tradeos_fastapi_token"));
  expect(hasStoredAuthToken).toBeNull();

  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
  await expect(page.locator("#fastapiTitle")).toHaveText("Connect to FastAPI");

  await page.reload();
  await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
});
