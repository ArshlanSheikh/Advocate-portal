# Payment Module Technical Reference (`backend/modules/payment/`)

> **Companion Document:** See [01-payment-architecture.md](./01-payment-architecture.md) for high-level architecture, external module integration flows, Venn responsibility boundaries, Razorpay architecture, and master lifecycle diagrams.

This document provides the complete technical inventory and implementation-level specification for all routes, controllers, validators, services, database models, security controls, and integration contracts in the centralized **Payment Module**.

---

## 1. Module Inventories (Overview First)

### 1.1 API Endpoint Overview

Mounted in [backend/modules/index.js](../../backend/modules/index.js#L31-L32) under `/api/v1/payments` ([payment.routes.js](../../backend/modules/payment/routes/payment.routes.js)) and `/api/v1/admin/payments` ([paymentAdmin.routes.js](../../backend/modules/payment/routes/paymentAdmin.routes.js)):

| No. | HTTP Method | Full Endpoint | Controller (`file`) | Purpose |
|---|---|---|---|---|
| 1 | `POST` | `/api/v1/payments/webhook` | `webhookHandler` (`payment.controller.js`) | Process signed Razorpay gateway webhook events |
| 2 | `GET` | `/api/v1/payments/me` | `getMyPayments` (`payment.controller.js`) | Retrieve authenticated user's payment history |
| 3 | `POST` | `/api/v1/payments/online` | `createOnlineOrder` (`payment.controller.js`) | Create generic online `PENDING` payment + Razorpay order |
| 4 | `POST` | `/api/v1/payments/verify` | `verifyOnline` (`payment.controller.js`) | Verify Razorpay checkout signature and finalize payment |
| 5 | `GET` | `/api/v1/payments` | `getPayments` (`payment.controller.js`) | List filtered payments across all users (Admin) |
| 6 | `POST` | `/api/v1/payments/offline` | `recordOffline` (`payment.controller.js`) | Record counter `CASH`, `BANK_TRANSFER`, or `OTHER` payment (Admin) |
| 7 | `GET` | `/api/v1/payments/admin/refunds` | `getAllRefunds` (`payment.controller.js`) | List filtered refund history across all services (Admin) |
| 8 | `GET` | `/api/v1/payments/:id` | `getPayment` (`payment.controller.js`) | Get single payment record (owner or `payment:read_all`) |
| 9 | `POST` | `/api/v1/payments/:id/resume` | `resumePayment` (`payment.controller.js`) | Reconcile or resume a user's `PENDING` online order |
| 10 | `POST` | `/api/v1/payments/:id/cancel` | `cancelPayment` (`payment.controller.js`) | Reconcile or cancel a user's `PENDING` online order |
| 11 | `GET` | `/api/v1/payments/:id/refunds` | `getPaymentRefunds` (`payment.controller.js`) | List refunds for a specific payment (owner or `payment:read_all`) |
| 12 | `POST` | `/api/v1/payments/:id/refunds` | `createRefund` (`payment.controller.js`) | Execute full or partial refund for a settled payment (Admin) |
| 13 | `POST` | `/api/v1/payments/:id/retry-callback` | `retryCallback` (`payment.controller.js`) | Retry failed downstream business module sync callback (Admin) |
| 14 | `GET` | `/api/v1/admin/payments/overview` | `getOverview` (`paymentAdmin.controller.js`) | Read-only KPI totals (`grossCollection`, `netCollection`, etc.) |
| 15 | `GET` | `/api/v1/admin/payments/analytics` | `getAnalytics` (`paymentAdmin.controller.js`) | Read-only time trend + method, service & status distributions |
| 16 | `GET` | `/api/v1/admin/payments/export` | `exportCsv` (`paymentAdmin.controller.js`) | Stream filtered payment ledger export as `text/csv` |
| 17 | `GET` | `/api/v1/admin/payments` | `listPayments` (`paymentAdmin.controller.js`) | Search, multi-filter, and paginate admin payment table |
| 18 | `GET` | `/api/v1/admin/payments/:id` | `getPaymentDetails` (`paymentAdmin.controller.js`) | Hydrated detail view (user, gateway, membership, refunds, timeline) |

> **Related Integrated Endpoints (Membership Module):** Membership exposes business-specific endpoints (`/api/v1/memberships/:id/pay`, `/api/v1/memberships/admin/:id/offline-payment`, `/api/v1/memberships/admin/:id/refund`, `/api/v1/memberships/me/:id/payments`) that compute/validate Membership rules first and then delegate internally to `paymentService`.

### 1.2 Controller Overview

| Controller | File Location | Responsibilities | Endpoints Handled |
|---|---|---|---|
| Payment Transaction Controller | [payment.controller.js](../../backend/modules/payment/controllers/payment.controller.js) | HTTP parameter extraction, auth context binding, standard JSON envelope serialization, `err.status` normalization | `#1` through `#13` (`/api/v1/payments/*`) |
| Admin Payment BI Controller | [paymentAdmin.controller.js](../../backend/modules/payment/controllers/paymentAdmin.controller.js) | Read-only overview, analytics facets, search/pagination, detail hydration, CSV header & attachment streaming | `#14` through `#18` (`/api/v1/admin/payments/*`) |

### 1.3 Service & Utility Overview (Names Only)

#### A. Core Payment & Callback Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 1 | `registerServiceHandler` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) (re-exported from `payment.helper.js`) | Core Payment Service |
| 2 | `retryServiceCallback` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Core Payment Service |

#### B. Online Payment Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 3 | `createOnlinePayment` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Online Payment Service |
| 4 | `resumePendingPayment` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Online Payment Service |
| 5 | `cancelPendingPayment` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Online Payment Service |
| 6 | `expireStalePendingPayments` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Online Payment Service |

#### C. Payment Verification & Reconciliation Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 7 | `verifyOnlinePayment` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Verification Service |
| 8 | `handleRazorpayWebhook` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Verification Service |
| 9 | `reconcilePendingPaymentWithGateway` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Verification Service |

#### D. Offline Payment Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 10 | `recordOfflinePayment` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Offline Payment Service |

#### E. Refund Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 11 | `initiateRefund` | [refund.service.js](../../backend/modules/payment/services/refund.service.js) (re-exported via `payment.service.js`) | Refund Service |
| 12 | `getRefundHistory` | [refund.service.js](../../backend/modules/payment/services/refund.service.js) (re-exported via `payment.service.js`) | Refund Service |

#### F. Payment Retrieval & Read-Only Admin BI Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 13 | `getPaymentById` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Retrieval Service |
| 14 | `listPayments` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Retrieval Service |
| 15 | `getPaymentsByService` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Retrieval Service |
| 16 | `getUserPaymentHistory` | [payment.service.js](../../backend/modules/payment/services/payment.service.js) | Payment Retrieval Service |
| 17 | `resolveTimelineRange` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |
| 18 | `getPaymentOverview` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |
| 19 | `getPaymentAnalytics` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |
| 20 | `getPayments` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |
| 21 | `getPaymentDetails` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |
| 22 | `exportPaymentsCsv` | [paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js) | Payment Retrieval / BI Service |

#### G. Razorpay Integration Services
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 23 | `validateRazorpayConfig` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 24 | `validateRazorpayWebhookSecret` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 25 | `createOrder` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 26 | `fetchOrderPayments` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 27 | `getCheckoutConfigForOrder` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 28 | `verifyPaymentSignature` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 29 | `verifyWebhookSignature` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 30 | `createRefund` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Razorpay Integration Service |
| 31 | `__setRazorpayClientForTest` | [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js) | Test-Only Hook (`NODE_ENV === "test"`) |

#### H. Validators & Supporting Helpers
| No. | Function / Export | File Location | Category |
|---|---|---|---|
| 32 | `validateCreateOnlinePayment`, `validateVerifyOnlinePayment`, `validateRecordOfflinePayment`, `validateInitiateRefund` | [payment.validator.js](../../backend/modules/payment/validators/payment.validator.js) | Request Validation Middleware |
| 33 | `registerServiceHandler`, `getServiceHandler`, `clearServiceHandlers`, `buildPaymentError`, `assertPositiveIntegerAmount`, `normalizeServiceRefId`, `canTransitionStatus`, `generateCode`, `generateUniqueFieldCode`, `buildPagination` | [payment.helper.js](../../backend/modules/payment/utils/payment.helper.js) | Internal Helper & Registry |

---

## 2. Detailed Controller Documentation

All API responses (except CSV export) use the envelope:
```json
{ "success": true, "message": "...", "data": {}, "error": null }
```
Any thrown error carrying `err.status` is mapped by `handleError(res, err, next)` to HTTP `err.status` with `{ success: false, message: err.message, data: null, error: err.errorCode || "PAYMENT_ERROR" }` (`"PAYMENT_ADMIN_ERROR"` in `paymentAdmin.controller.js`); unexpected errors pass to Express global error middleware via `next(err)`.

### 2.1 Payment Transaction Controller (`backend/modules/payment/controllers/payment.controller.js`)

```mermaid
flowchart LR
    REQ["HTTP Request (/api/v1/payments/*)"] --> AUTH{"Public Webhook OR authenticate?"}
    AUTH -- "Webhook" --> WH["webhookHandler -> paymentService.handleRazorpayWebhook"]
    AUTH -- "User / Admin Route" --> PERM["requirePermission + optional paymentActionLimiter + Validator"]
    PERM --> CTL["Controller Handler"]
    CTL --> SVC["paymentService / refundService"]
    SVC -- "err.status Set" --> E_STAT["Return HTTP err.status Envelope"]
    SVC -- "Unexpected Error" --> NEXT["next(err) Global Error Handler"]
    SVC -- "Success" --> OK["Return 200 / 201 JSON Envelope"]
```

#### 1. `createOnlineOrder`
- **Route:** `POST /api/v1/payments/online`
- **Middleware:** `authenticate`, `requirePermission("payment:create_own")`, `rateLimitPolicy("paymentAction")`, `validateCreateOnlinePayment`
- **Service Called:** `paymentService.createOnlinePayment`
- **Request Body:** `{ amount (int paise), currency? (3-char, default INR), serviceType, serviceReferenceId?, metadata?, remarks? }`
- **Response (`201`):** `{ payment, order: { provider, providerOrderId, amount, currency, keyId } }`
- **DB Interaction:** Creates `Payment` (`PENDING`, `ONLINE`, `RAZORPAY`, `expiresAt` +15 min).

#### 2. `verifyOnline`
- **Route:** `POST /api/v1/payments/verify`
- **Middleware:** `authenticate`, `requirePermission("payment:create_own")`, `rateLimitPolicy("paymentAction")`, `validateVerifyOnlinePayment`
- **Service Called:** `paymentService.verifyOnlinePayment` (passes `actorUserId: req.user.id` and `canAccessAll: hasPermission(req.user.permissions, "payment:read_all")`)
- **Request Body:** `{ paymentId?, providerOrderId, providerPaymentId, providerSignature }`
- **Response (`200`):** `"Payment verified successfully"` or `"Payment already verified"` with `{ payment, alreadyProcessed, callbackDelivered, handlerResult, callbackError }`
- **Errors:** `400` invalid signature/payload/mismatch, `403` non-owner, `404` missing payment, `409` invalid status / duplicate `providerPaymentId`.

#### 3. `webhookHandler`
- **Route:** `POST /api/v1/payments/webhook`
- **Middleware:** Global rate limiter only (no JWT; authenticated via `x-razorpay-signature` header against `req.rawBody` captured by `express.json({ verify })` in [app.js](../../backend/app.js#L25-L33))
- **Service Called:** `paymentService.handleRazorpayWebhook({ rawBody, signature, payload: req.body })`
- **Response (`200`):** `"Webhook processed"` with `{ processed, idempotentSkip?, payment?, callbackDelivered?, reason?, event? }`
- **Errors:** `400 INVALID_WEBHOOK_SIGNATURE`, `500 RAZORPAY_CONFIG_ERROR` if webhook secret is missing/demo.

#### 4. `recordOffline`
- **Route:** `POST /api/v1/payments/offline`
- **Middleware:** `authenticate`, `requirePermission("payment:record_offline")`, `validateRecordOfflinePayment`
- **Service Called:** `paymentService.recordOfflinePayment` (injects `recordedBy: req.user.id`, `actorRole: req.user.role`, `ipAddress: req.ip`)
- **Request Body:** `{ userId, amount, currency?, serviceType, serviceReferenceId?, paymentMethod ("CASH"|"BANK_TRANSFER"|"OTHER"), receivedAt?, transactionReference? (required for BANK_TRANSFER), remarks?, metadata? }`
- **Response (`201`):** `{ payment, callbackDelivered, handlerResult, callbackError }`

#### 5. `resumePayment`
- **Route:** `POST /api/v1/payments/:id/resume`
- **Middleware:** `authenticate`, `requirePermission("payment:create_own")`, `rateLimitPolicy("paymentAction")`
- **Service Called:** `paymentService.resumePendingPayment`
- **Params:** `:id` (Payment `_id`)
- **Response (`200`):** `{ alreadyCompleted, recoveredFromGateway, payment, order, callbackDelivered }`
- **Errors:** `400`, `403`, `404`, `409 ORDER_EXPIRED / INVALID_STATUS_TRANSITION`.

#### 6. `cancelPayment`
- **Route:** `POST /api/v1/payments/:id/cancel`
- **Middleware:** `authenticate`, `requirePermission("payment:create_own")`
- **Service Called:** `paymentService.cancelPendingPayment`
- **Response (`200`):** `{ payment, cancelled, recoveredFromGateway, callbackDelivered }`

#### 7. `getMyPayments`
- **Route:** `GET /api/v1/payments/me`
- **Middleware:** `authenticate`, `requirePermission("payment:read_own")`
- **Service Called:** `paymentService.getUserPaymentHistory` (`userId` forced to `req.user.id`)
- **Query Params:** `serviceType`, `paymentStatus`, `paymentMethod`, `startDate`, `endDate`, `page`, `limit`
- **Response (`200`):** `{ payments, total, page, totalPages }`

#### 8. `getPayment`
- **Route:** `GET /api/v1/payments/:id`
- **Middleware:** `authenticate` (ownership enforced in service unless `payment:read_all`)
- **Service Called:** `paymentService.getPaymentById`
- **Response (`200`):** `{ payment }`

#### 9. `getPayments`
- **Route:** `GET /api/v1/payments`
- **Middleware:** `authenticate`, `requirePermission("payment:read_all")`
- **Service Called:** `paymentService.listPayments`
- **Query Params:** `userId`, `serviceType`, `serviceReferenceId`, `paymentMethod`, `paymentStatus`, `startDate`, `endDate`, `search`, `page`, `limit`
- **Response (`200`):** `{ payments, total, page, totalPages }`

#### 10. `createRefund`
- **Route:** `POST /api/v1/payments/:id/refunds`
- **Middleware:** `authenticate`, `requirePermission("payment:refund")`, `validateInitiateRefund`
- **Service Called:** `refundService.initiateRefund`
- **Request Body:** `{ refundAmount (int paise), reason, refundMethod?, referenceDetails?, metadata? }`
- **Response (`201`):** `{ refund, payment }`
- **Errors:** `400` invalid amount/balance/method, `404`, `409 REFUND_CONFLICT`, `502 GATEWAY_REFUND_FAILED`.

#### 11. `getPaymentRefunds`
- **Route:** `GET /api/v1/payments/:id/refunds`
- **Middleware:** `authenticate`
- **Services Called:** `paymentService.getPaymentById` (authorizes access) → `refundService.getRefundHistory`
- **Response (`200`):** `{ refunds, total, page, totalPages }`

#### 12. `getAllRefunds`
- **Route:** `GET /api/v1/payments/admin/refunds`
- **Middleware:** `authenticate`, `requirePermission("payment:read_all")`
- **Service Called:** `refundService.getRefundHistory`
- **Query Params:** `userId`, `serviceType`, `refundStatus`, `page`, `limit`
- **Response (`200`):** `{ refunds, total, page, totalPages }`

#### 13. `retryCallback`
- **Route:** `POST /api/v1/payments/:id/retry-callback`
- **Middleware:** `authenticate`, `requirePermission("payment:record_offline")`
- **Service Called:** `paymentService.retryServiceCallback`
- **Response (`200`):** `{ payment, delivered, handlerResult, callbackError? }`

---

### 2.2 Admin Payment BI Controller (`backend/modules/payment/controllers/paymentAdmin.controller.js`)

All 5 endpoints share `authenticate` + `requirePermission("payment:read_all")`, strictly perform `GET` read-only queries, and pass `req.query` (or `req.params.id`) directly to `paymentAdminService`:

| Handler | Route | Service Call | Response |
|---|---|---|---|
| `getOverview` | `GET /api/v1/admin/payments/overview` | `paymentAdminService.getPaymentOverview(req.query)` | `200` `{ timeline, startDate, endDate, overview }` |
| `getAnalytics` | `GET /api/v1/admin/payments/analytics` | `paymentAdminService.getPaymentAnalytics(req.query)` | `200` `{ timeline, startDate, endDate, granularity, trend, byMethod, byService, byStatus }` |
| `listPayments` | `GET /api/v1/admin/payments` | `paymentAdminService.getPayments(req.query)` | `200` `{ timeline, startDate, endDate, payments, pagination }` |
| `getPaymentDetails` | `GET /api/v1/admin/payments/:id` | `paymentAdminService.getPaymentDetails(req.params.id)` | `200` `{ payment, user, onlineInfo, offlineInfo, serviceInfo, refunds, lifecycleEvents }` |
| `exportCsv` | `GET /api/v1/admin/payments/export` | `paymentAdminService.exportPaymentsCsv(req.query)` | `200` `text/csv` attachment `payments-report-YYYY-MM-DD.csv` |

---

## 3. Detailed Service Documentation

### 3.1 Core & Online Services (`payment.service.js`)

#### `createOnlinePayment`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L92-L152) — Creates Razorpay order and persists `PENDING` `Payment`.
- **Usage:** Called by `payment.controller.createOnlineOrder` and `membershipPayment.service.createMembershipOnlinePayment`.
- **Input:** `{ userId, amount, currency = "INR", serviceType, serviceReferenceId = null, metadata = {}, remarks = "", recordedBy = null, expiresInMs = 900000 }` (`expiresInMs` defaults to `DEFAULT_ONLINE_ORDER_EXPIRY_MS` = 15 minutes; Membership overrides to `60000` ms = 1 minute).
- **Internal Execution:**
  1. Validates `userId` ObjectId, positive integer `amount` (`assertPositiveIntegerAmount`), and `serviceType` ∈ `SERVICE_TYPES`.
  2. Generates unique `paymentReference` (`PAY-YYYY-XXXXXXXX`).
  3. Calls `razorpayService.createOrder(...)` (hits Razorpay API via SDK).
  4. Computes `expiresAt = Date.now() + Math.max(5000, Number(expiresInMs) || DEFAULT_ONLINE_ORDER_EXPIRY_MS)`.
  5. Inserts `Payment` (`paymentStatus: "PENDING"`, `callbackStatus: getServiceHandler(serviceType) ? "PENDING" : "NOT_APPLICABLE"`).
- **Output:** `{ payment, order: { provider: "RAZORPAY", providerOrderId, amount, currency, keyId } }`.
- **Side Effects:** Live/Test Razorpay order creation + 1 MongoDB `payments` insert.

#### `verifyOnlinePayment`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L254-L328) — Authenticates checkout callback payload and completes payment.
- **Usage:** Called by `payment.controller.verifyOnline`.
- **Input:** `{ paymentId = null, providerOrderId, providerPaymentId, providerSignature, actorUserId = null, canAccessAll = false }`.
- **Internal Execution:**
  1. Loads `Payment` by `_id` (if `paymentId` given) or `{ providerOrderId }`.
  2. Checks existence (`404`), ownership (`403`), `paymentProvider === "RAZORPAY"` (`400`), and `providerOrderId` match (`400`).
  3. If already in `SUCCESS`/`PARTIALLY_REFUNDED`/`REFUNDED` with matching `providerPaymentId`, returns idempotently (`alreadyProcessed: true`).
  4. Checks `canTransitionStatus(payment.paymentStatus, "SUCCESS")` (`409` if `CANCELLED` or already settled with another ID).
  5. Runs `razorpayService.verifyPaymentSignature`. If invalid: updates `{ _id, paymentStatus: "PENDING" }` → `"FAILED"` and throws `400 INVALID_SIGNATURE`.
  6. Calls `finalizeOnlineSuccess(...)`: validates no other Payment claimed `providerPaymentId` (`409 DUPLICATE_PROVIDER_PAYMENT`), generates `REC-*` receipt, atomically updates `PENDING`/`FAILED` → `SUCCESS`, dispatches service callback, creates user `Notification`.
- **Output:** `{ payment, alreadyProcessed, callbackDelivered, handlerResult, callbackError }`.

```mermaid
flowchart TD
    S["verifyOnlinePayment"] --> L{"Found, Authorized & Order Match?"}
    L -- No --> E1["Throw 400 / 403 / 404 / 409"]
    L -- Yes --> ID{"Settled & Same providerPaymentId?"}
    ID -- Yes --> RET1["Return alreadyProcessed: true"]
    ID -- No --> ST{"canTransitionStatus(status, 'SUCCESS')?"}
    ST -- No --> E409["Throw 409 INVALID_STATUS_TRANSITION"]
    ST -- Yes --> SIG["razorpayService.verifyPaymentSignature"]
    SIG -- False --> MFAIL["Payment PENDING -> FAILED; Throw 400"]
    SIG -- True --> CLM{"providerPaymentId Already Used By Another Payment?"}
    CLM -- Yes --> E409D["Throw 409 DUPLICATE_PROVIDER_PAYMENT"]
    CLM -- No --> UPD["Atomic Update -> SUCCESS + Receipt + Dispatch Callback + User Notification"]
```

#### `handleRazorpayWebhook`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L336-L393) — Asynchronous Razorpay server-to-server reconciler.
- **Usage:** Called by `payment.controller.webhookHandler`.
- **Input:** `{ rawBody, signature, payload }`.
- **Internal Execution:**
  1. Verifies `rawBody` HMAC via `razorpayService.verifyWebhookSignature` (`400` on mismatch; `500` if webhook secret invalid/missing).
  2. Extracts `event`, `paymentEntity.order_id`, `paymentEntity.id`. Returns `{ processed: false }` cleanly if `order_id` missing or no matching local `Payment` found.
  3. Builds `eventFingerprint = "${event}:${gatewayPaymentId || orderId}"`; skips immediately if `payment.webhookEvents` already includes it (`idempotentSkip: true`).
  4. Handles `payment.failed` (`PENDING` → `FAILED` + records error description) or `payment.captured`/`order.paid` (if already settled, records fingerprint and returns; else calls `finalizeOnlineSuccess` with `allowedStatuses: ["PENDING", "FAILED", "CANCELLED"]`).
- **Output:** `{ processed, idempotentSkip?, payment?, callbackDelivered?, reason?, event? }`.

#### `reconcilePendingPaymentWithGateway`, `resumePendingPayment`, `cancelPendingPayment`, `expireStalePendingPayments`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L219-L677) — Safe checkout recovery & lock cleanup.
- **Usage:** HTTP `/resume`, `/cancel`, and Membership (`createMembershipOnlinePayment` + `getMyMembershipDetail` calling `expireStalePendingPayments`). Accepts injectable `fetchGatewayPayments = razorpayService.fetchOrderPayments` for testing.
- **Execution Rules:**
  - `reconcilePendingPaymentWithGateway`: Skips offline/non-Razorpay or missing `providerOrderId`. Calls `fetchOrderPayments(providerOrderId)`; if any gateway payment has `status === "captured"`, recovers Payment to `SUCCESS` + triggers callback!
  - `resumePendingPayment`: Authorizes owner (`403`) & online Razorpay provider; reconciles with gateway first; if `expiresAt <= now` marks `FAILED` and throws `409 ORDER_EXPIRED`; otherwise returns `razorpayService.getCheckoutConfigForOrder(payment)`.
  - `cancelPendingPayment`: Authorizes user, reconciles with gateway first (`recoveredFromGateway: true` if already captured), otherwise transitions `PENDING -> CANCELLED`.
  - `expireStalePendingPayments`: Scans `PENDING` online payments for `serviceType` (+ optional `serviceReferenceId`) whose `expiresAt` (or `createdAt + lockWindowMs`) has elapsed, reconciles each with gateway, and transitions uncaptured ones to `FAILED`.

#### `recordOfflinePayment`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L395-L499) — Immediate counter/bank payment persistence.
- **Usage:** `payment.controller.recordOffline`, `membershipPayment.service.recordMembershipOfflinePayment`.
- **Execution:** Validates `userId`, `recordedBy`, integer paise `amount`, `serviceType`, offline method (`CASH`, `BANK_TRANSFER`, `OTHER`), `receivedAt` date, and requires non-empty `transactionReference` when `paymentMethod === "BANK_TRANSFER"`. Creates `Payment` (`SUCCESS`, `OFFLINE`, `PAY-*`, `REC-*`), inserts `AuditLog` (`PAYMENT_OFFLINE_RECORDED`), runs `dispatchServiceNotification`, and creates user `Notification`.

#### `retryServiceCallback`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L679-L712) — Admin recovery for `callbackStatus: "FAILED"`.
- **Execution:** Validates payment exists and status ∈ `["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"]`, re-invokes `dispatchServiceNotification(payment)`, logs `AuditLog` (`PAYMENT_CALLBACK_RETRIED`).

#### `getPaymentById`, `listPayments`, `getPaymentsByService`, `getUserPaymentHistory`
- **Basic Info:** [payment.service.js](../../backend/modules/payment/services/payment.service.js#L714-L858) — Service-isolated queries.
- **`getPaymentById` Cross-Module Guard:** Accepts `allowedServiceTypes` array (Membership passes `["MEMBERSHIP"]`) throwing `403 FORBIDDEN` if a module requests another module's transaction, plus owner check (`!canAccessAll`).

---

### 3.2 Refund Services (`refund.service.js`)

#### `initiateRefund`
- **Basic Info:** [refund.service.js](../../backend/modules/payment/services/refund.service.js#L19-L195) — Atomic partial & full refund processor.
- **Usage:** `payment.controller.createRefund`, `membershipPayment.service.refundMembershipPayment`.
- **Input:** `{ paymentId, refundAmount, reason, refundMethod = null, referenceDetails = "", requestedBy, processedBy = null, actorRole = "ADMIN", ipAddress = "", metadata = {} }`.
- **Internal Execution:**
  1. Validates ObjectIds, non-empty `reason`, positive integer `refundAmount`, payment exists (`404`), status ∈ `["SUCCESS", "PARTIALLY_REFUNDED"]`, and `refundAmount <= amount - refundedAmount`.
  2. Guards online vs offline rules: online payments require `RAZORPAY` refund method; offline payments reject `RAZORPAY` refundMethod and require non-empty `referenceDetails`.
  3. Generates `RFD-YYYY-XXXXXXXX`.
  4. **Atomic Balance Reservation:** `Payment.findOneAndUpdate` matching `{ _id, paymentStatus: { $in: ["SUCCESS", "PARTIALLY_REFUNDED"] }, $expr: { $lte: [{ $add: ["$refundedAmount", refundAmount] }, "$amount"] } }`, setting `refundedAmount` and switching `paymentStatus` to `"REFUNDED"` or `"PARTIALLY_REFUNDED"`. Throws `409 REFUND_CONFLICT` if lost concurrent race.
  5. For online Razorpay payments, calls `razorpayService.createRefund(...)`. On error, **rolls back** `refundedAmount` and restores `paymentStatus`, throwing `502 GATEWAY_REFUND_FAILED`.
  6. Creates `Refund` document + `AuditLog` (`PAYMENT_REFUND_PROCESSED`).
- **Output:** `{ refund, payment: reservedPayment }`.

#### `getRefundHistory`
- **Basic Info:** [refund.service.js](../../backend/modules/payment/services/refund.service.js#L197-L235) — Paginated refund ledger filtered by `paymentId`, `userId`, `serviceType`, `refundStatus`.

---

### 3.3 Admin BI Service (`paymentAdmin.service.js`)

Strictly read-only service ([paymentAdmin.service.js](../../backend/modules/payment/services/paymentAdmin.service.js)):
- **Canonical Timestamp (`effectiveDate`):** Normalizes date range filtering and charting on `{ $ifNull: ["$receivedAt", "$createdAt"] }` inside `buildAdminPaymentContext`, avoiding arbitrary mixing of timestamps.
- **`resolveTimelineRange`:** Supports `today`, `yesterday`, `this_week` (Monday UTC start), `this_month`, `last_month`, `this_year`, `custom` (`startDate`/`endDate`), and `all_time`. Selects `hourly`, `daily`, or `monthly` chart bucket granularity.
- **Collected Status Definition:** `COLLECTED_STATUSES = ["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"]`. `PENDING`, `FAILED`, and `CANCELLED` are counted separately and never added to `grossCollection`, `onlineCollection`, or `offlineCollection`.
- **`getPaymentOverview`:** Computes single `$group` totals + `netCollection = Math.max(0, grossCollection - totalRefunds)`.
- **`getPaymentAnalytics`:** Runs single `$facet` pipeline returning `trend`, `byMethod`, `byService`, and `byStatus`.
- **`getPayments`:** Server-side search across `paymentReference`, `receiptNumber`, `providerOrderId`, `providerPaymentId`, `transactionReference`, `serviceReferenceId`, `ObjectId`, and matched `User` (`fullName`, `email`, `mobile`), plus `$lookup` user info and DB `$skip`/`$limit` pagination (max 100/page).
- **`getPaymentDetails`:** Hydrates `payment`, `user` + `UserProfile`, `onlineInfo`/`offlineInfo`, read-only `UserMembership` lookup (`serviceInfo`), `refunds`, and sorted `lifecycleEvents` built solely from stored timestamps + `AuditLog`.
- **`exportPaymentsCsv`:** Aggregates up to 5,000 matching rows with CSV-injection/delimiter cell escaping.

---

### 3.4 Razorpay Adapter Service (`razorpay.service.js`)

See [01-payment-architecture.md §4](./01-payment-architecture.md#4-razorpay-integration-architecture) for full diagrams. Summary of exported APIs in [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js):
- `validateRazorpayConfig({ nodeEnv, requireWebhookSecret })`: Enforces non-empty, non-placeholder, non-demo `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`; in `production`, requires `rzp_live_*` and enforces `validateRazorpayWebhookSecret()`.
- `validateRazorpayWebhookSecret()`: Strictly validates `RAZORPAY_WEBHOOK_SECRET` before any webhook verification.
- `createOrder({ amount, currency, receipt, notes })`: SDK `orders.create` → returns `{ providerOrderId, amount, currency, keyId }`.
- `fetchOrderPayments(providerOrderId)`: SDK `orders.fetchPayments` → returns Razorpay payment items array.
- `getCheckoutConfigForOrder(payment)`: Returns `{ provider: "RAZORPAY", providerOrderId, amount, currency, keyId }`.
- `verifyPaymentSignature({ orderId, paymentId, signature })`: `rzpUtils.validatePaymentVerification`.
- `verifyWebhookSignature({ rawBody, signature })`: `rzpUtils.validateWebhookSignature`.
- `createRefund({ providerPaymentId, refundAmount, notes })`: SDK `payments.refund` → `{ providerRefundId, status }`.
- `__setRazorpayClientForTest(client)`: Throws outside `NODE_ENV === "test"`.

---

### 3.5 Request Validators (`payment.validator.js`) & Helpers (`payment.helper.js`)

- **Validators ([payment.validator.js](../../backend/modules/payment/validators/payment.validator.js)):**
  - `validateCreateOnlinePayment`: Integer `amount > 0`, valid `SERVICE_TYPES`, optional 3-char `currency`.
  - `validateVerifyOnlinePayment`: Non-empty `providerOrderId`, `providerPaymentId`, `providerSignature`.
  - `validateRecordOfflinePayment`: Valid `userId` ObjectId, integer `amount > 0`, valid `SERVICE_TYPES`, valid `OFFLINE_PAYMENT_METHODS`, required `transactionReference` if `BANK_TRANSFER`, valid `receivedAt` date.
  - `validateInitiateRefund`: Integer `refundAmount > 0`, non-empty `reason`, optional valid `REFUND_METHODS`.
- **Helpers ([payment.helper.js](../../backend/modules/payment/utils/payment.helper.js)):**
  - `serviceHandlers` (`Map`) + `registerServiceHandler` / `getServiceHandler` / `clearServiceHandlers`.
  - `ALLOWED_TRANSITIONS` + `canTransitionStatus`.
  - `generateUniqueFieldCode` checking DB uniqueness via `Model.exists`.

---

## 4. Database Models & Index Reference

### 4.1 `Payment` Model (`payments`) — [payment.model.js](../../backend/modules/payment/models/payment.model.js)

| Field | Type & Constraints | Default / Enum | Index |
|---|---|---|---|
| `paymentReference` | `String`, required, trim | — | `unique: true` |
| `userId` | `ObjectId` ref `User`, required | — | `index: true`, compound `{ userId, createdAt: -1 }` |
| `amount` | `Number`, min `1`, `Number.isInteger` (paise) | — | — |
| `refundedAmount` | `Number`, min `0`, `Number.isInteger` (paise) | `0` | — |
| `currency` | `String`, uppercase, trim | `"INR"` | — |
| `serviceType` | `String`, required | `MEMBERSHIP`, `DONATION`, `VAKALATNAMA`, `OTHER` | `index: true`, compound `{ serviceType, serviceReferenceId, paymentStatus, expiresAt }` |
| `serviceReferenceId` | `String`, trim | `null` | `index: true`, compound |
| `paymentMethod` | `String`, required | `ONLINE`, `CASH`, `BANK_TRANSFER`, `OTHER` | `index: true`, `{ paymentMethod, receivedAt: -1 }` |
| `paymentProvider` | `String`, required | `RAZORPAY`, `OFFLINE` | `index: true` |
| `paymentStatus` | `String` | `PENDING` (`PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `PARTIALLY_REFUNDED`, `REFUNDED`) | `index: true`, `{ paymentStatus, createdAt: -1 }` |
| `providerOrderId` | `String`, trim | `null` | **Partial unique** where `$type: "string"` |
| `providerPaymentId` | `String`, trim | `null` | **Partial unique** where `$type: "string"` |
| `providerSignature` | `String`, `select: false` | `null` | — |
| `transactionReference` | `String`, trim | `null` | `index: true` |
| `receiptNumber` | `String`, trim | `null` | **Partial unique** where `$type: "string"` |
| `receivedAt` | `Date` | `null` | `index: true`, `{ paymentMethod, receivedAt: -1 }` |
| `expiresAt` | `Date` | `null` | `index: true`, compound with `serviceType` |
| `remarks` | `String`, trim, max 500 | `""` | — |
| `metadata` | `Mixed` | `{}` | — |
| `recordedBy` | `ObjectId` ref `User` | `null` | — |
| `webhookEvents` | `[String]` | `[]` | — |
| `callbackStatus` | `String` | `NOT_APPLICABLE` (`NOT_APPLICABLE`, `PENDING`, `DELIVERED`, `FAILED`) | `index: true` |
| `callbackError` | `String`, trim | `""` | — |

### 4.2 `Refund` Model (`refunds`) — [refund.model.js](../../backend/modules/payment/models/refund.model.js)

| Field | Type & Constraints | Default / Enum | Index |
|---|---|---|---|
| `refundReference` | `String`, required, trim | — | `unique: true` |
| `paymentId` | `ObjectId` ref `Payment`, required | — | `index: true`, `{ paymentId, createdAt: -1 }` |
| `userId` | `ObjectId` ref `User`, required | — | `index: true` |
| `serviceType` | `String`, required | `SERVICE_TYPES` | `index: true` |
| `serviceReferenceId` | `String`, trim | `null` | `index: true` |
| `refundAmount` | `Number`, min `1`, `Number.isInteger` (paise) | — | — |
| `currency` | `String`, uppercase | `"INR"` | — |
| `refundMethod` | `String`, required | `RAZORPAY`, `CASH`, `BANK_TRANSFER`, `OTHER` | — |
| `refundStatus` | `String` | `PENDING` (`PENDING`, `PROCESSED`, `FAILED`) | `index: true` |
| `providerRefundId` | `String`, trim | `null` | **Partial unique** where `$type: "string"` |
| `reason` | `String`, required, max 500 | — | — |
| `referenceDetails` | `String`, max 300 | `""` | — |
| `requestedBy` / `processedBy` | `ObjectId` ref `User` | required / `null` | — |
| `processedAt` | `Date` | `null` | — |
| `metadata` | `Mixed` | `{}` | — |

---

## 5. Security, Reliability, Concurrency & Error Handling

### 5.1 Implemented Safeguards

| Feature | Actual Implementation | Status | Observation |
|---|---|---|---|
| **Authentication & RBAC** | `authenticate` JWT middleware + `requirePermission` (`payment:create_own`, `payment:read_own`, `payment:read_all`, `payment:record_offline`, `payment:refund`) + owner IDOR checks | Implemented | Non-admin users cannot access other users' orders, resume/cancel others' pending payments, or view admin BI routes |
| **Credential & Mode Security** | `validateRazorpayConfig` + `validateRazorpayWebhookSecret` | Implemented | Zero fallback secrets; `NODE_ENV=production` rejects `rzp_test_*`; key secrets never sent to frontend |
| **Webhook Integrity & Replay Safety** | Raw UTF-8 payload (`req.rawBody`), HMAC-SHA256 verification, `$addToSet` `webhookEvents` fingerprint deduplication | Implemented | Protects against forged webhooks and duplicate webhook delivery |
| **Rate Limiting** | Global limiter (300/15m) + `paymentAction` limiter (`rateLimit.config.js`: 15/min members, 30/min admin, 50/min superAdmin) | Implemented | Throttles online create, verify, and resume endpoints |
| **Atomic State & Balance Guards** | `findOneAndUpdate` preconditions on payment completion & refund `$expr` balance check + gateway failure rollback | Implemented | Prevents concurrent partial refunds from exceeding `Payment.amount` |
| **Partial Unique DB Indexes** | Unique partial string indexes on `providerOrderId`, `providerPaymentId`, `receiptNumber`, `providerRefundId` | Implemented | Prevents duplicate gateway ID claims while letting offline records store `null` |
| **Secret Isolation** | `providerSignature` marked `select: false` | Implemented | Omitted from normal reads and Admin payment detail responses |

### 5.2 Identified Gaps & Architectural Observations

| Area | Current Behaviour | Status | Observation / Risk |
|---|---|---|---|
| **Razorpay Order Orphan Risk** | `razorpayService.createOrder()` executes before `Payment.create()` | Partial | If MongoDB write fails after Razorpay order creation, an unreferenced Razorpay order exists remotely (non-payable from portal UI, minor cleanup/reconcile concern) |
| **Idempotency Keys on Creation** | No `Idempotency-Key` header table on `POST /payments/online` | Gap | Double-clicks inside the generic endpoint create two `PENDING` orders unless gated by business logic (Membership mitigates this with its 60s `PENDING_PAYMENT_EXISTS` lock) |
| **Multi-Document Transactions** | Payment, AuditLog, Notification, and Membership updates run sequentially without MongoDB replica-set sessions | Observation | Compensated by atomic `findOneAndUpdate` preconditions, idempotent handlers, `callbackStatus: "FAILED"` + `/retry-callback`, and refund rollback; however, a failure between `initiateRefund` and `revertInstallmentsForRefund` inside `refundMembershipPayment` is not rolled back atomically |
| **Refund Webhooks** | `handleRazorpayWebhook` handles `payment.captured`, `order.paid`, `payment.failed` only | Partial | Async Razorpay `refund.processed` / `refund.failed` webhooks are not yet handled; refunds rely on synchronous API response |
| **`CHEQUE` Filter Discrepancy** | `paymentAdmin.service.js` allows `paymentMethod="CHEQUE"` filter & emits a `CHEQUE` analytics bucket, while `payment.model.js` `PAYMENT_METHODS` only permits `["ONLINE", "CASH", "BANK_TRANSFER", "OTHER"]` | Minor Inconsistency | Filtering by `CHEQUE` always returns 0 rows today unless `CHEQUE` is added to `PAYMENT_METHODS` or removed from BI buckets |
| **Startup Dependency Timing** | `membershipPaymentService.registerMembershipPaymentCallback()` registers on controller/module load | Design Choice | Works because `modules/index.js` imports `membershipRoutes` at app load; standalone Payment unit tests call `clearServiceHandlers()` |

---

## 6. Architectural Responsibilities & Future Module Guidelines

### 6.1 Responsibility Comparison Table

| Responsibility | Payment Module | Business Module (e.g. Membership, Future Donation/Vakalatnama) |
|---|---|---|
| **Fee Calculation & Pricing Rules** | Validates integer paise > 0 | **Owns** authoritative price calculation on backend |
| **Eligibility, Deadlines & Concurrency Lock** | Enforces generic `expiresAt` session expiry | **Owns** user eligibility & business active-order locks |
| **Razorpay Order, Checkout Config, Signature & Webhooks** | **Owns exclusively** | Never calls `razorpay.service.js` directly |
| **Central `Payment` & `Refund` Persistence** | **Owns exclusively** | Passes `serviceType`, `serviceReferenceId`, `metadata` |
| **Downstream Benefit Allocation & Reversal** | Dispatches idempotent callback & tracks `callbackStatus` | **Owns** business state updates & validation before refund |
| **Admin Financial Dashboard & CSV Export** | **Owns exclusively** (`paymentAdmin.service.js`) | Exposes domain-specific operational dashboards |

### 6.2 Developer Blueprint for Future Modules (`DONATION`, `VAKALATNAMA`, etc.)

When implementing a new revenue/fee module in `backend/modules/<feature>/`:

1. **Import Only the Module Facade:**
   ```javascript
   import { paymentService, OFFLINE_PAYMENT_METHODS } from "../../payment/index.js";
   ```
   Never import `Payment`, `Refund`, or `razorpayService` directly for business mutations.
2. **Register One Idempotent Startup Callback:**
   Call `paymentService.registerServiceHandler("VAKALATNAMA", async (payment) => { ... })` when the module loads. Make the handler **strictly idempotent** on `payment._id` / `payment.paymentReference` so duplicate verification/webhook/retry calls never double-credit a record.
3. **Expose Business Initiation Endpoints Instead of Relying on Generic `/payments/online`:**
   For fixed or calculated fees, validate eligibility and compute `amount` (integer paise) on the backend inside your module controller/service, then delegate to `paymentService.createOnlinePayment({ userId, amount, serviceType, serviceReferenceId, metadata, expiresInMs })`.
4. **Integrate Frontend With [razorpayCheckout.js](../../frontend/src/utils/razorpayCheckout.js):**
   Pass `{ order, user, description, onVerify, onCancel, onError }` directly to `launchRazorpayCheckout`—never duplicate `<script>` checks or gateway keys in feature UIs.
5. **Reconcile Stale Pending Orders When Listing or Checking Locks:**
   Call `paymentService.expireStalePendingPayments({ serviceType, serviceReferenceId })` before rejecting concurrent checkout attempts so captured gateway payments are recovered automatically.
6. **Guard Cross-Module Reads & Refunds:**
   - When reading a payment inside a feature controller/service, pass `allowedServiceTypes: ["YOUR_TYPE"]` to `paymentService.getPaymentById(...)`.
   - When refunding, validate business refund eligibility first, call `paymentService.initiateRefund(...)`, and update your feature record accordingly.
