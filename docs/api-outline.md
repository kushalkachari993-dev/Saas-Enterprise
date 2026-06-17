# FastAPI Endpoint Outline

All tenant-scoped endpoints must resolve the active `tenant_id` from the authenticated user membership, route workspace, or platform admin override. Do not accept client-provided `tenant_id` for ordinary business users.

## Auth and Tenants

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/password-reset/request`
- `POST /auth/password-reset/confirm`
- `POST /tenants`
- `GET /tenants/current`
- `PATCH /tenants/current`
- `POST /tenants/current/logo`

## Users and Roles

- `GET /users`
- `POST /users/invite`
- `POST /users/invitations/{invitation_id}/accept`
- `PATCH /users/{user_id}/role`
- `PATCH /users/{user_id}/disable`
- `GET /roles`
- `GET /audit-logs`

## Business Page

- `GET /business-pages/current`
- `PATCH /business-pages/current`
- `POST /business-pages/current/publish`
- `POST /business-pages/current/unpublish`
- `GET /public/business/{slug}`
- `POST /public/business/{slug}/enquiries`

## Customers

- `GET /customers`
- `POST /customers`
- `GET /customers/{customer_id}`
- `PATCH /customers/{customer_id}`
- `DELETE /customers/{customer_id}`

## Products and Prices

- `GET /products`
- `POST /products`
- `PATCH /products/{product_id}`
- `GET /daily-prices`
- `POST /daily-prices`
- `POST /daily-prices/upload`
- `GET /daily-prices/trends`

## Inventory, Purchases, Orders

- `GET /inventory`
- `GET /inventory/summary`
- `GET /inventory/batches`
- `POST /inventory/batches`
- `GET /inventory/movements`
- `POST /inventory/movements`
- `POST /inventory/adjustments`
- `GET /stock-movements`
- `GET /suppliers`
- `POST /suppliers`
- `PATCH /suppliers/{supplier_id}`
- `GET /purchase-orders`
- `POST /purchase-orders`
- `GET /sales-orders`
- `POST /sales-orders`
- `POST /sales-orders/{order_id}/dispatch`
- `PATCH /sales-orders/{order_id}/dispatch`
- `PATCH /sales-orders/{order_id}/payment`

## Payments

- `GET /payments`
- `POST /payments`
- `PATCH /payments/{payment_id}`
- `DELETE /payments/{payment_id}`
- `GET /payments/summary`

## Notifications and AI

- `GET /notification-templates`
- `POST /notifications/generate-ai-message`
- `POST /notifications`
- `POST /notifications/{notification_id}/send`
- `POST /notifications/{notification_id}/retry-failed`
- `GET /notification-logs`
- `POST /ai/price-message`
- `POST /ai/payment-reminder`
- `POST /ai/business-summary`

## Reports

- `GET /reports/sales`
- `GET /reports/purchases`
- `GET /reports/inventory`
- `GET /reports/payments`
- `GET /reports/customers`
- `GET /reports/suppliers`
- `GET /reports/price-history`
- `GET /reports/business-summary`

## Super Admin

- `GET /admin/tenants`
- `PATCH /admin/tenants/{tenant_id}/status`
- `GET /admin/subscriptions`
- `GET /admin/usage`
- `GET /admin/system-health`
- `PATCH /admin/global-settings`
