import { test, expect } from "@playwright/test";

test("React production workspace completes customer, fulfilment, and notification workflows", async ({ page }) => {
  const unique = Date.now().toString(36);
  const customerName = `API Customer ${unique}`;
  const productName = `API Product ${unique}`;
  const message = `Live delivery check ${unique}`;

  await page.addInitScript(() => {
    window.localStorage.setItem("tradeos_workspace_mode", "fastapi");
    window.localStorage.setItem("tradeos_react_fastapi_base", "http://127.0.0.1:8010");
  });
  await page.goto("/?developer=1");
  await expect(page.getByRole("heading", { name: "Secure sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Seed demo" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.getByRole("button", { name: "Customers", exact: true }).click();
  const customerForm = page.getByRole("heading", { name: "Create customer" }).locator("..").locator("..");
  await customerForm.getByLabel("Name").fill(customerName);
  await customerForm.getByLabel("Phone").fill(`9${String(Date.now()).slice(-9)}`);
  await customerForm.getByLabel("Email").fill(`${unique}@example.com`);
  await customerForm.getByLabel("Location").fill("Kottayam");
  await customerForm.getByRole("button", { name: "Add customer" }).click();
  let customerRow = page.getByRole("row", { name: new RegExp(customerName) });
  await expect(customerRow).toBeVisible();
  await customerRow.getByRole("button", { name: "Edit" }).click();
  const customerDialog = page.getByRole("dialog", { name: "Edit customer" });
  await customerDialog.getByLabel("Location").fill("Kochi");
  await customerDialog.getByRole("button", { name: "Save customer" }).click();
  customerRow = page.getByRole("row", { name: new RegExp(`${customerName}.*Kochi`) });
  await expect(customerRow).toBeVisible();

  await page.getByRole("button", { name: "Products", exact: true }).click();
  const productForm = page.getByRole("heading", { name: "Create product" }).locator("..").locator("..");
  await productForm.getByLabel("Name").fill(productName);
  await productForm.getByLabel("Grade").fill("Premium");
  await productForm.getByLabel("Default price").fill("150");
  await productForm.getByRole("button", { name: "Add product" }).click();
  let productRow = page.getByRole("row", { name: new RegExp(productName) });
  await expect(productRow).toBeVisible();
  await productRow.getByRole("button", { name: "Edit" }).click();
  const productDialog = page.getByRole("dialog", { name: "Edit product" });
  await productDialog.getByLabel("Default price").fill("175");
  await productDialog.getByRole("button", { name: "Save product" }).click();
  productRow = page.getByRole("row", { name: new RegExp(productName) });
  await expect(productRow).toContainText("175");

  await page.getByRole("button", { name: "Operations", exact: true }).click();
  const batchForm = page.getByRole("heading", { name: "Create inventory batch" }).locator("..").locator("..");
  await batchForm.getByLabel("Product").selectOption({ label: productName });
  await batchForm.getByLabel("Quantity").fill("10");
  await batchForm.getByRole("button", { name: "Add batch" }).click();
  const saleForm = page.getByRole("heading", { name: "Create sales order" }).locator("..").locator("..");
  await saleForm.getByLabel("Customer").selectOption({ label: customerName });
  await saleForm.getByLabel("Product").selectOption({ label: productName });
  await saleForm.getByLabel("Quantity").fill("1");
  await saleForm.getByLabel("Unit price").fill("175");
  await saleForm.getByRole("button", { name: "Add sale" }).click();
  let orderRow = page.getByRole("row").filter({ hasText: customerName }).first();
  await orderRow.getByRole("button", { name: "Dispatch" }).click();
  await page.getByRole("dialog", { name: "Dispatch sales order" }).getByRole("button", { name: "Dispatch order" }).click();
  orderRow = page.getByRole("row").filter({ hasText: customerName }).first();
  await orderRow.getByRole("button", { name: "Mark paid" }).click();
  await expect(page.getByRole("row").filter({ hasText: customerName }).first()).toContainText("paid");

  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  const notificationForm = page.getByRole("heading", { name: "Create notification" }).locator("..").locator("..");
  await notificationForm.getByLabel("Channel").selectOption("email");
  await notificationForm.getByLabel("Message").fill(message);
  await notificationForm.getByRole("button", { name: "Save draft" }).click();
  let notificationRow = page.getByRole("row").filter({ hasText: message });
  await notificationRow.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog", { name: "Approve notification" }).getByRole("button", { name: "Approve" }).click();
  notificationRow = page.getByRole("row").filter({ hasText: message });
  await notificationRow.getByRole("button", { name: "Send" }).click();
  await page.getByRole("dialog", { name: "Send notification" }).getByRole("button", { name: "Queue delivery" }).click();
  await expect(page.getByRole("row").filter({ hasText: message })).toContainText("queued");
});
