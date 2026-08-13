import { test, expect } from "@playwright/test";

test("React design system shell remains visually stable", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("tradeos_workspace_mode", "fastapi");
    window.localStorage.setItem("tradeos_react_fastapi_base", "http://127.0.0.1:8010");
  });

  await page.goto("http://127.0.0.1:5173/");
  await expect(page.getByRole("heading", { name: "Secure sign in" })).toBeVisible();
  await expect(page.getByText("Business workspace")).toBeVisible();
  await expect(page.getByText("Developer tools")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Seed demo" })).toHaveCount(0);
  await expect(page.getByText("Workspace temporarily unavailable")).toBeVisible();

  await expect(page.locator(".app-shell")).toHaveScreenshot("react-fastapi-auth-shell.png", {
    animations: "disabled",
    maxDiffPixelRatio: 0.03
  });
});
