# Payment Module Architecture (`backend/modules/payment/`)

> **Companion Document:** See [02-payment-technical-reference.md](./02-payment-technical-reference.md) for the complete inventory of HTTP endpoints, controllers, services, schemas, error handling matrix, and future module onboarding contracts.

This document explains how the centralized **Payment Module** is designed, how external modules (currently **Membership**) integrate with it, how requests and Razorpay operations flow internally, and how financial records are modeled and protected across their full lifecycle.

---

## 1. Payment Module Overview

### What Is the Payment Module?

The **Payment Module** (`backend/modules/payment/`) is the centralized financial transaction engine for the Bar Association Portal. Every monetary operation in the application—whether online via Razorpay or offline at the Bar office counter—passes through this module to maintain a single authoritative financial ledger (`payments`) and refund ledger (`refunds`).

### Why Does the Application Need a Separate Payment Module?

1. **Single Financial Source of Truth:** Consolidates online Razorpay orders, counter cash receipts, bank transfers, and refunds into one standardized collection (`payments`) with uniform identifiers (`PAY-YYYY-XXXXXXXX`, `REC-YYYY-XXXXXXXX`, `RFD-YYYY-XXXXXXXX`).
2. **Gateway Isolation:** Encapsulates official `razorpay` Node SDK usage, HMAC-SHA256 verification, webhook deduplication, and refund processing inside one module so business modules never import or call gateway credentials.
3. **Strict Domain Decoupling:** Business modules own their own pricing, eligibility, deadlines, and installment/benefit rules, while delegating money movement and transaction persistence cleanly via service calls and an in-process callback registry (`registerServiceHandler`).
4. **Centralized Reporting & Auditability:** Enables a cross-service Admin Payment Dashboard (`/api/v1/admin/payments/*`) and unified `AuditLog` tracking without duplicating ledger queries across business modules.

### Ownership & System Boundaries

| Boundary | Owned By Payment Module | Owned By Integrating Business Modules |
|---|---|---|
| **Core Responsibility** | Money collection, Razorpay gateway lifecycle, refunds, financial receipts, admin BI ledger | Fee calculation, eligibility checks, business enrollment/order state, benefit allocation |
| **External Systems** | Razorpay REST API (`orders.create`, `orders.fetchPayments`, `payments.refund`), Razorpay Webhooks, MongoDB (`payments`, `refunds`), `notifications`, `auditlogs` | Business collections (e.g., `memberships`, `usermemberships`) |
| **Public Module Surface** | Exported via [index.js](../../backend/modules/payment/index.js): `paymentService`, `refundService`, `razorpayService`, `paymentAdminService`, `paymentRoutes`, `paymentAdminRoutes`, models & enum constants | Invokes `paymentService` functions & registers a `serviceType` callback |

### High-Level Architecture Overview

```mermaid
flowchart LR
    title["High-Level Payment System Context"]
    style title fill:none,stroke:none,font-weight:bold

    FE["React Frontend & Razorpay Checkout JS"]
    BM["Business Modules (Membership active; Donation & Vakalatnama reserved)"]
    PM["Central Payment Module (backend/modules/payment)"]
    RZ["Razorpay Gateway (Live/Test API & Webhooks)"]
    DB["MongoDB (payments, refunds, auditlogs, notifications)"]

    FE -->|"HTTPS API Calls"| PM
    FE -->|"HTTPS API Calls"| BM
    FE <-->|"Checkout SDK Modal"| RZ
    BM <-->|"In-Process Service Calls & Callback Hook"| PM
    PM <-->|"Official razorpay Node SDK & Signed Webhooks"| RZ
    PM <-->|"Mongoose Persistence & Aggregation"| DB
```

---

## 2. External Architecture – How Other Modules Use Payment

Today, **Membership** (`backend/modules/membership/`) is the only active business module integrated with Payment. `DONATION`, `VAKALATNAMA`, and `OTHER` exist as reserved enum values in `SERVICE_TYPES` ([payment.model.js](../../backend/modules/payment/models/payment.model.js#L3)), allowing generic payment endpoints (`/api/v1/payments/online`, `/offline`, `/:id/refunds`) to store them, though no dedicated business modules or callback handlers exist for them yet.

Also at startup, [server.js](../../backend/server.js#L27) calls `razorpayService.validateRazorpayConfig()` directly so misconfigured Razorpay keys fail fast before HTTP traffic is accepted.

### 2.1 Basic Module Integration Flowchart

```mermaid
flowchart TD
    A["User Triggers Business Payment (e.g., Select Months)"]
    B["Business Module Controller"]
    C["Business Module Service (Validate Rules & Compute Paise Amount)"]
    D["Payment Module Service (createOnlinePayment)"]
    E["Razorpay Service (orders.create via SDK)"]
    F["MongoDB (Save PENDING Payment) & Return Order DTO"]
    G["Frontend Opens Razorpay Checkout"]
    H["Payment Verification (/api/v1/payments/verify or /webhook)"]
    I["Payment Dispatches Registered Service Callback"]
    J["Business Module Updates Its Records (e.g., Allocate Months)"]

    A --> B --> C --> D --> E --> F --> G --> H --> I --> J
```

### 2.2 Detailed Cross-Module Component Integration

The diagram below distinguishes **HTTP API requests**, **in-process JS service calls**, **in-memory callback dispatch**, **external Razorpay API calls**, and **database operations**:

```mermaid
flowchart TB
    subgraph ClientLayer ["Client & External Gateway"]
        UI["UserMembership / Admin UI"]
        RZP_GW["Razorpay Cloud API & Checkout"]
    end

    subgraph MembershipModule ["Membership Module (backend/modules/membership)"]
        MC_PAY["membershipPayment.controller.js"]
        MS_PAY["membershipPayment.service.js"]
        MS_INST["installment.service.js"]
        MS_DASH["membershipDashboard.service.js"]
    end

    subgraph PaymentModule ["Central Payment Module (backend/modules/payment)"]
        PR["payment.routes.js & paymentAdmin.routes.js"]
        PC["payment.controller.js & paymentAdmin.controller.js"]
        PS["payment.service.js (Public Service Facade & Callback Map)"]
        RS["refund.service.js"]
        RZ["razorpay.service.js"]
        PAS["paymentAdmin.service.js (Read-Only BI)"]
        PMOD["Payment & Refund Models"]
    end

    subgraph SharedInfra ["Startup & Shared Stores"]
        SRV["server.js (Startup Check)"]
        MDB["MongoDB"]
    end

    UI -->|"HTTP POST /memberships/:id/pay"| MC_PAY
    UI -->|"HTTP POST /payments/verify, /resume, /cancel"| PR
    UI -->|"HTTP GET /admin/payments/*"| PR
    RZP_GW -->|"HTTP POST /payments/webhook"| PR
    UI <-->|"window.Razorpay"| RZP_GW

    MC_PAY -->|"JS call"| MS_PAY
    MS_PAY -->|"JS: registerServiceHandler, createOnlinePayment, recordOfflinePayment, initiateRefund, expireStalePendingPayments"| PS
    MS_DASH -->|"JS: expireStalePendingPayments, getPaymentsByService, getRefundHistory"| PS
    SRV -->|"JS at boot: validateRazorpayConfig"| RZ

    PR --> PC
    PC -->|"JS call"| PS
    PC -->|"JS call"| RS
    PC -->|"JS call"| PAS

    PS -->|"Callback Map: handler(payment)"| MS_INST
    PS -->|"JS: createOrder, fetchOrderPayments, getCheckoutConfigForOrder, verify*"| RZ
    RS -->|"JS: createRefund"| RZ
    RZ <-->|"HTTPS Razorpay Node SDK"| RZP_GW

    PS -->|"Mongoose CRUD"| PMOD
    RS -->|"Mongoose Atomic Update"| PMOD
    PAS -->|"Mongoose Aggregation (Read-Only)"| PMOD
    PAS -.->|"Read-Only Lookup: UserMembership"| MDB
    PMOD <-->|"MongoDB Driver"| MDB
```

### 2.3 Individual Module Integration Flowcharts

#### A. Membership Module Integration (`MEMBERSHIP`) – Active Implementation

**Key source files:**
- Routes: [membershipPayment.routes.js](../../backend/modules/membership/routes/membershipPayment.routes.js), [membershipAdmin.routes.js](../../backend/modules/membership/routes/membershipAdmin.routes.js)
- Controller: [membershipPayment.controller.js](../../backend/modules/membership/controllers/membershipPayment.controller.js)
- Services: [membershipPayment.service.js](../../backend/modules/membership/services/membershipPayment.service.js), [installment.service.js](../../backend/modules/membership/services/installment.service.js), [membershipDashboard.service.js](../../backend/modules/membership/services/membershipDashboard.service.js)

##### A1. Membership Online Payment & Allocation Flow

```mermaid
flowchart TD
    S(["Start: Advocate Selects Months to Pay"]) --> R["POST /api/v1/memberships/:id/pay"]
    R --> C["membershipPayment.controller.createOnlineOrder"]
    C --> V{"Valid Member, Unblocked Enrollment & Whole Months <= unpaidMonths?"}
    V -- No --> E400["Return 400 / 403 / 404"]
    V -- Yes --> EXP["paymentService.expireStalePendingPayments"]
    EXP --> LCK{"Active Non-Expired PENDING Online Order Exists?"}
    LCK -- Yes --> E409["Return 409 PENDING_PAYMENT_EXISTS"]
    LCK -- No --> CALC["Compute amount = monthsCount * monthlyFee (paise)"]
    CALC --> CO["paymentService.createOnlinePayment"]
    CO --> RZP1["razorpayService.createOrder via SDK -> Save PENDING Payment (expiresAt = +60s)"]
    RZP1 --> RES["Return 201 { payment, order, allocationPreview }"]
    RES --> CKO["Frontend launchRazorpayCheckout Opens window.Razorpay"]

    CKO -- "Checkout Closed / Dismissed" --> PEND["Order Remains PENDING; User Sees Resume / Cancel Options"]
    CKO -- "User Completes Checkout" --> VRF["POST /api/v1/payments/verify"]
    RZP_WH["Async: Razorpay POST /api/v1/payments/webhook"] --> WH["paymentService.handleRazorpayWebhook"]

    VRF --> VSVC["paymentService.verifyOnlinePayment"]
    VSVC --> SIG{"HMAC Signature Valid?"}
    SIG -- No --> MARKF["Set Payment PENDING -> FAILED; Return 400"]
    SIG -- Yes --> FIN["finalizeOnlineSuccess: Atomic PENDING/FAILED -> SUCCESS + Receipt"]

    WH --> WSIG{"Webhook Signature Valid?"}
    WSIG -- Yes --> FIN

    FIN --> DISP["dispatchServiceNotification ('MEMBERSHIP' Handler)"]
    DISP --> ALLOC["installmentService.allocatePaymentToInstallments(payment)"]
    ALLOC --> OK{"Allocation Succeeded?"}
    OK -- Yes --> DONE["Installments Marked PAID, Callback DELIVERED, Counters Synced"]
    OK -- "Throws Error" --> FAILCB["Payment Remains SUCCESS; callbackStatus = FAILED; Admin Retries Later"]
```

##### A2. Membership Offline Payment & Refund Flows

```mermaid
flowchart LR
    subgraph OfflineFlow ["Membership Offline Payment Flow"]
        O1["POST /api/v1/memberships/admin/:id/offline-payment"] --> O2["Validate Member & monthsCount * monthlyFee"]
        O2 --> O3["paymentService.recordOfflinePayment (SUCCESS + AuditLog)"]
        O3 --> O4["Callback: allocatePaymentToInstallments"]
    end

    subgraph RefundFlow ["Membership Refund Flow"]
        RF1["POST /api/v1/memberships/admin/:id/refund"] --> RF2["paymentService.getPaymentById (allowedServiceTypes: MEMBERSHIP)"]
        RF2 --> RF3["validateRefundInstallmentReversal (Must Equal Whole Month Multiple)"]
        RF3 --> RF4["paymentService.initiateRefund (Razorpay API / Offline Audit)"]
        RF4 --> RF5["installmentService.revertInstallmentsForRefund + AuditLog"]
    end
```

##### A3. Membership Read-Time Stale Expiry Sync

Notice [membershipDashboard.service.js](../../backend/modules/membership/services/membershipDashboard.service.js#L211) invokes `paymentService.expireStalePendingPayments({ serviceType: "MEMBERSHIP", serviceReferenceId })` before returning `getMyMembershipDetail`, ensuring stale `PENDING` online orders are reconciled with Razorpay or expired to `FAILED` so the user is unblocked.

---

#### B. Donation (`DONATION`), Vakalatnama (`VAKALATNAMA`), and Other (`OTHER`) – Reserved Status

| Feature Area | Actual Status in Codebase | Notes |
|---|---|---|
| `SERVICE_TYPES` Enum | **Implemented** in `payment.model.js` | `["MEMBERSHIP", "DONATION", "VAKALATNAMA", "OTHER"]` |
| Generic Payment APIs (`/payments/online`, `/offline`, `/:id/refunds`) & Admin BI | **Implemented** | Supports creating, querying, filtering, and refunding these `serviceType` strings |
| Dedicated Business Modules (`backend/modules/donation`, `vakalatnama`) | **Not Implemented Yet** | No business controllers, routes, models, or `registerServiceHandler` callbacks exist yet |

```mermaid
flowchart TD
    NOTE["Status: Generic Payment Support Only (No Dedicated Business Module Yet)"]
    style NOTE fill:#fff7e6,stroke:#d97706
    U["Authorized Caller or Admin"] --> API["POST /api/v1/payments/online OR /offline (serviceType: DONATION / VAKALATNAMA / OTHER)"]
    API --> PS["paymentService Persists Payment Record"]
    PS --> CB{"Handler Registered in serviceHandlers?"}
    CB -- No --> NA["callbackStatus = NOT_APPLICABLE (Transaction Still Recorded Cleanly)"]
```

---

### 2.4 Venn-Style Responsibility Diagrams

The diagram below shows exclusive Payment ownership (left), shared integration contracts (overlap), and exclusive Business Module ownership (right):

```mermaid
flowchart LR
    subgraph PaymentExclusive ["Exclusive to Payment Module"]
        P1["Razorpay SDK Client & Config Validation"]
        P2["HMAC Payment & Webhook Signature Checks"]
        P3["Order ID, Payment ID & Receipt Generation"]
        P4["Webhook Idempotency (webhookEvents)"]
        P5["Centralized Refund Balance Locking"]
        P6["Global Ledger, CSV Export & BI Analytics"]
    end

    subgraph SharedBoundary ["Shared Integration Contract"]
        S1["Payment Initiation (serviceType, serviceReferenceId, server paise amount)"]
        S2["Payment Identifiers (_id, paymentReference, metadata)"]
        S3["Callback Registration & Retry Hook (registerServiceHandler)"]
        S4["Refund Validation Before Execution"]
    end

    subgraph BusinessExclusive ["Exclusive to Business Module (e.g., Membership)"]
        B1["Eligibility & User Enrollment Rules"]
        B2["Plan Pricing & Whole-Month Fee Calculation"]
        B3["Pending Order Cooldown Policy (60s Lock)"]
        B4["Installment Schedule Allocation & Reversal"]
        B5["Blocking, Deadlines & Overdue Statuses"]
    end

    PaymentExclusive --- SharedBoundary --- BusinessExclusive
```

**Boundary Summary:**
- Business modules never call `razorpay.service.js` or touch the `Payment`/`Refund` Mongoose models directly during mutations.
- The single read-only cross-module exception is `paymentAdmin.service.js` (`getPaymentDetails`), which performs a `.lean()` lookup on `UserMembership` strictly to display membership context and allocated installments on the Admin detail view without calling any mutating Membership service.
- Payment never interprets `monthsCount`, `monthlyFee`, or `installments`—it simply stores business-supplied `metadata` and forwards the verified `payment` object back to the registered handler.

---

## 3. Internal Payment Module Architecture

### 3.1 Basic Request Lifecycle Flowchart

```mermaid
flowchart TD
    A["Incoming HTTP Request (/api/v1/payments or /api/v1/admin/payments)"]
    B["Express Middleware (app.js rawBody capture & Global Rate Limiter)"]
    C["Module Router (payment.routes.js or paymentAdmin.routes.js)"]
    D["Auth, RBAC Permission, Action Rate Limit & Input Validator"]
    E["Controller (payment.controller.js or paymentAdmin.controller.js)"]
    F["Service Layer (payment.service, refund.service, paymentAdmin.service)"]
    G["Gateway Adapter (razorpay.service.js)"]
    H["MongoDB & Razorpay API"]

    A --> B --> C --> D --> E --> F
    F --> G --> H
    F --> H
```

### 3.2 Detailed Layered Architecture

```mermaid
flowchart TB
    subgraph EntryLayer ["1. HTTP & Security Entry Layer"]
        APP["app.js: express.json verify captures req.rawBody"]
        RT["payment.routes.js (13 routes) & paymentAdmin.routes.js (5 GET routes)"]
        MW["auth.middleware.js (authenticate, requirePermission) + rateLimitPolicy('paymentAction')"]
        VAL["payment.validator.js (validateCreateOnlinePayment, validateVerifyOnlinePayment, validateRecordOfflinePayment, validateInitiateRefund)"]
    end

    subgraph ControllerLayer ["2. Thin HTTP Controller Layer"]
        CTRL["payment.controller.js (13 handlers) & paymentAdmin.controller.js (5 handlers)"]
    end

    subgraph ServiceLayer ["3. Core Business-Agnostic Service Layer"]
        PSVC["payment.service.js (Order/Verify/Webhook/Offline/Resume/Cancel/Expire/Retry/Query)"]
        RSVC["refund.service.js (Atomic Reservation + Gateway/Offline Refund)"]
        ASVC["paymentAdmin.service.js (Read-Only KPIs, Facet Analytics, Search, CSV)"]
    end

    subgraph AdapterAndHelpers ["4. Gateway Adapter, Helpers & Data Layer"]
        RZSVC["razorpay.service.js (Live/Test Config Validation, SDK Wrapper, HMAC Verification)"]
        HLP["payment.helper.js (State Transition Map, Handler Registry, Codes, Pagination, Legacy Guard)"]
        MDL["payment.model.js & refund.model.js"]
        SIDE["AuditLog (users/admin), Notification (notifications), User/UserProfile/UserMembership (Reads)"]
    end

    APP --> RT --> MW --> VAL --> CTRL
    CTRL --> PSVC & RSVC & ASVC
    PSVC --> RZSVC & HLP & MDL & SIDE
    RSVC --> RZSVC & HLP & MDL & SIDE
    ASVC --> HLP & MDL & SIDE
```

**Layer Responsibilities:**
- **Entry Layer:** Captures raw UTF-8 payload bytes in [app.js](../../backend/app.js#L25-L33) before JSON parsing (essential for HMAC webhook verification), enforces JWT authentication and fine-grained RBAC (`payment:create_own`, `payment:read_own`, `payment:read_all`, `payment:record_offline`, `payment:refund`), applies role-tiered `paymentAction` rate limiting, and rejects malformed payloads early in [payment.validator.js](../../backend/modules/payment/validators/payment.validator.js).
- **Controller Layer:** Extracts HTTP params/user context cleanly, forwards to services, and maps `err.status` exceptions to the standard `{ success, message, data, error }` JSON envelope (or `text/csv` stream for exports).
- **Service Layer:** Enforces monetary integer invariants (paise), state transition rules (`canTransitionStatus`), idempotency, gateway reconciliation, atomic refund reservation, and non-blocking callback dispatch.
- **Adapter & Data Layer:** Isolates Razorpay SDK calls, strictly validates credentials without hardcoded fallbacks, and enforces partial unique database indexes.

### 3.3 Core Internal Operation Flowcharts

For exact parameter signatures, return payloads, and validation tables, cross-reference [02-payment-technical-reference.md](./02-payment-technical-reference.md#4-detailed-service--function-documentation).

#### 1. Online Payment Creation & Razorpay Order Flow (`createOnlinePayment`)

```mermaid
flowchart TD
    IN["Input: userId, amount, serviceType, serviceReferenceId, expiresInMs"] --> VAL["Validate ObjectId, Positive Integer Paise & SERVICE_TYPES Enum"]
    VAL -- Invalid --> ERR["Throw 400 BuildPaymentError"]
    VAL -- Valid --> CODE["generateUniqueFieldCode('PAY')"]
    CODE --> RZP["razorpayService.createOrder (validateRazorpayConfig + SDK orders.create)"]
    RZP -- "SDK Failure / Missing Config" --> FAIL["Propagate Error (No Payment Created in DB)"]
    RZP -- "Order Created" --> INS["Payment.create (status: PENDING, providerOrderId, expiresAt)"]
    INS --> OUT["Return { payment, order: { provider, providerOrderId, amount, currency, keyId } }"]
```

#### 2. Payment Verification Flow (`verifyOnlinePayment`)

```mermaid
flowchart TD
    IN["Input: paymentId?, providerOrderId, providerPaymentId, providerSignature"] --> FIND["Find Payment by _id or providerOrderId + Ownership & Legacy Guard"]
    FIND -- Not Found / Forbidden / Mismatch --> ERR["Throw 404 / 403 / 400 / 409"]
    FIND -- Found --> IDEM{"Already Completed With Same providerPaymentId?"}
    IDEM -- Yes --> RET_IDEM["Return { payment, alreadyProcessed: true }"]
    IDEM -- No --> TRANS{"canTransitionStatus(paymentStatus, 'SUCCESS')?"}
    TRANS -- No --> E409["Throw 409 INVALID_STATUS_TRANSITION"]
    TRANS -- Yes --> SIG["razorpayService.verifyPaymentSignature"]
    SIG -- Invalid --> FAIL_UPD["Update PENDING -> FAILED; Throw 400 INVALID_SIGNATURE"]
    SIG -- Valid --> FIN["finalizeOnlineSuccess -> Set SUCCESS, receiptNumber, dispatchServiceNotification & User Notification"]
```

#### 3. Webhook Processing Flow (`handleRazorpayWebhook`)

```mermaid
flowchart TD
    WH["Input: rawBody, signature, payload"] --> VSIG["razorpayService.verifyWebhookSignature"]
    VSIG -- Invalid --> E400["Throw 400 INVALID_WEBHOOK_SIGNATURE"]
    VSIG -- Valid --> EXT["Extract event, entity.order_id, entity.id"]
    EXT --> HAS_OID{"order_id Present & Payment Found?"}
    HAS_OID -- No --> SKIP["Return { processed: false }"]
    HAS_OID -- Yes --> FP{"webhookEvents Contains 'event:id'?"}
    FP -- Yes --> REPLAY["Return { processed: true, idempotentSkip: true }"]
    FP -- No --> EV{"Event Type?"}
    EV -- "payment.failed" --> PFAIL["Update PENDING -> FAILED + $addToSet webhookEvents"]
    EV -- "payment.captured / order.paid" --> SUC{"Already SUCCESS / REFUNDED?"}
    SUC -- Yes --> TAG["$addToSet webhookEvents; Return idempotentSkip: true"]
    SUC -- No --> REC["finalizeOnlineSuccess (Allows PENDING / FAILED / CANCELLED Recovery)"]
```

#### 4. Gateway Reconciliation, Resume, Cancel & Stale Expiry Flows

```mermaid
flowchart TD
    subgraph RECON ["reconcilePendingPaymentWithGateway(payment)"]
        R1{"Online Razorpay + providerOrderId + PENDING/FAILED/CANCELLED?"} -- No --> RN["Return reconciledAsSuccess: false"]
        R1 -- Yes --> RF["razorpayService.fetchOrderPayments(providerOrderId)"]
        RF --> RC{"Any Gateway Payment status == 'captured'?"}
        RC -- No --> RN
        RC -- Yes --> RS["finalizeOnlineSuccess -> Return reconciledAsSuccess: true"]
    end

    subgraph RESUME ["resumePendingPayment"]
        P1["Authorize Owner & Razorpay Check"] --> P2["Run reconcilePendingPaymentWithGateway"]
        P2 -- Captured --> P3["Return alreadyCompleted: true, recoveredFromGateway: true"]
        P2 -- Not Captured --> P4{"Expired (expiresAt <= now)?"}
        P4 -- Yes --> P5["Mark PENDING -> FAILED; Throw 409 ORDER_EXPIRED"]
        P4 -- No --> P6["Return getCheckoutConfigForOrder(payment)"]
    end

    subgraph CANCEL ["cancelPendingPayment"]
        C1["Authorize Owner"] --> C2["Run reconcilePendingPaymentWithGateway"]
        C2 -- Captured --> C3["Return cancelled: false, recoveredFromGateway: true"]
        C2 -- Not Captured --> C4["Update status = CANCELLED; Return cancelled: true"]
    end
```

#### 5. Offline Payment & Refund Flows

```mermaid
flowchart TD
    subgraph OFF ["recordOfflinePayment"]
        OF1["Validate userId, recordedBy, Integer Paise, Offline Method & Bank UTR"] --> OF2["Generate Unique PAY & REC Codes"]
        OF2 --> OF3["Payment.create (status: SUCCESS, provider: OFFLINE)"]
        OF3 --> OF4["AuditLog.create + dispatchServiceNotification + Notification"]
    end

    subgraph REF ["initiateRefund (refund.service.js)"]
        RF1["Validate Payment Status (SUCCESS / PARTIALLY_REFUNDED) & Balance"] --> RF2["Validate Method Rules (RAZORPAY vs Offline Reference)"]
        RF2 --> RF3["Atomic findOneAndUpdate: Increment refundedAmount & Set PARTIALLY_REFUNDED / REFUNDED"]
        RF3 -- Balance Conflict --> RF4["Throw 409 REFUND_CONFLICT"]
        RF3 -- Reserved --> RF5{"Online RAZORPAY Payment?"}
        RF5 -- Yes --> RF6["razorpayService.createRefund via SDK"]
        RF6 -- Gateway Error --> RF7["Rollback Payment refundedAmount & status; Throw 502"]
        RF6 -- Ok --> RF8["Refund.create + AuditLog.create"]
        RF5 -- No Offline --> RF8
    end
```

---

## 4. Razorpay Integration Architecture

### Simple Integration Chain

```text
Business Module / HTTP Controller  ──▶  paymentService / refundService  ──▶  razorpay.service.js  ──▶  Official Razorpay Node SDK  ──▶  Razorpay Gateway
```

### Detailed Configuration, Initialization & Gateway Operations

All Razorpay-specific code lives strictly inside [razorpay.service.js](../../backend/modules/payment/services/razorpay.service.js), using the official `razorpay` Node SDK exclusively.

```mermaid
flowchart TD
    subgraph ConfigGuard ["Credential & Environment Validation (validateRazorpayConfig)"]
        V1["Read Trimmed RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET"] --> V2{"Key ID or Key Secret Empty, 'placeholder', or Demo Literal?"}
        V2 -- Yes --> VERR["Throw 500 RAZORPAY_CONFIG_ERROR"]
        V2 -- No --> V3{"NODE_ENV == 'production'?"}
        V3 -- Yes --> V4{"keyId Starts With 'rzp_live_' & Webhook Secret Valid?"}
        V4 -- No --> VERR
        V4 -- Yes --> VOK["Valid Live Config Returned"]
        V3 -- "No (dev / test)" --> V5["Webhook Secret Optional at Boot (Checked Strictly When /webhook Fires); Returns Config"]
    end

    subgraph ClientFactory ["createClient()"]
        CF1["validateRazorpayConfig()"] --> CF2{"NODE_ENV == 'test' AND testClientOverride Set?"}
        CF2 -- Yes --> CF3["Return Isolated Test Mock Client"]
        CF2 -- No --> CF4["Return new Razorpay({ key_id, key_secret })"]
    end
```

### Razorpay Operation Matrix

| Operation | Function | SDK / Utility Call | Failure / Security Behaviour |
|---|---|---|---|
| **Startup Validation** | `validateRazorpayConfig` | Env validation (called in `server.js` outside `test`) | Fails fast on server start if keys are missing/placeholder or if `rzp_test_*` is used in `production` |
| **Order Creation** | `createOrder` | `client.orders.create({ amount, currency, receipt, notes })` | No DB record saved if Razorpay rejects; `receipt` sliced to 40 chars |
| **Order Payment Lookup** | `fetchOrderPayments` | `client.orders.fetchPayments(providerOrderId)` | Returns captured/authorized payments for safe reconciliation before resume/cancel/expiry |
| **Resume Checkout Config** | `getCheckoutConfigForOrder` | Reads validated `keyId` + existing `providerOrderId` | Throws 400 `MISSING_PROVIDER_ORDER_ID` if `providerOrderId` absent |
| **Checkout Signature Check** | `verifyPaymentSignature` | `rzpUtils.validatePaymentVerification({ order_id, payment_id }, signature, keySecret)` | Uses `validateRazorpayConfig()` (zero fallback secrets); marks `PENDING -> FAILED` on mismatch |
| **Webhook Signature Check** | `verifyWebhookSignature` | `rzpUtils.validateWebhookSignature(rawBody, signature, webhookSecret)` | Enforces `validateRazorpayWebhookSecret()` in **all** environments including development |
| **Refund Execution** | `createRefund` | `client.payments.refund(providerPaymentId, { amount, notes })` | Reservation rolls back cleanly in `refund.service.js` if Razorpay returns an error |

> **Credential Safety:** `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are never returned by API controllers or exposed to the frontend. Only the public `keyId` (`rzp_live_*` or `rzp_test_*`) is sent to `window.Razorpay`.

---

## 5. Database Architecture & Lifecycles

### 5.1 Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ PAYMENTS : "owns (userId)"
    USERS ||--o{ PAYMENTS : "records_offline (recordedBy)"
    USERS ||--o{ REFUNDS : "owns (userId)"
    USERS ||--o{ REFUNDS : "requests_or_processes (requestedBy, processedBy)"
    PAYMENTS ||--o{ REFUNDS : "has_refunds (paymentId)"
    USER_MEMBERSHIPS ||--o{ PAYMENTS : "polymorphic_link (serviceReferenceId as string)"
    USER_MEMBERSHIPS ||--o{ REFUNDS : "polymorphic_link (serviceReferenceId as string)"
    PAYMENTS ||--o{ AUDIT_LOGS : "audited_by (targetId)"
    PAYMENTS ||--o{ NOTIFICATIONS : "triggers (relatedEntityId)"

    PAYMENTS {
        ObjectId _id PK
        string paymentReference UK
        ObjectId userId FK
        int amount "Positive integer paise"
        int refundedAmount "Default 0, integer paise"
        string serviceType "MEMBERSHIP|DONATION|VAKALATNAMA|OTHER"
        string serviceReferenceId "String ref to feature record"
        string paymentMethod "ONLINE|CASH|BANK_TRANSFER|OTHER"
        string paymentProvider "RAZORPAY|OFFLINE"
        string paymentStatus "PENDING|SUCCESS|FAILED|CANCELLED|PARTIALLY_REFUNDED|REFUNDED"
        string providerOrderId UK_partial
        string providerPaymentId UK_partial
        string providerSignature "select: false"
        string receiptNumber UK_partial
        string callbackStatus "NOT_APPLICABLE|PENDING|DELIVERED|FAILED"
        date expiresAt
        array webhookEvents
    }

    REFUNDS {
        ObjectId _id PK
        string refundReference UK
        ObjectId paymentId FK
        ObjectId userId FK
        string serviceType
        string serviceReferenceId
        int refundAmount "Positive integer paise"
        string refundMethod "RAZORPAY|CASH|BANK_TRANSFER|OTHER"
        string refundStatus "PENDING|PROCESSED|FAILED"
        string providerRefundId UK_partial
        string reason
    }
```

### 5.2 Collection Ownership & Polymorphic Association

- **`payments` (`Payment`)** and **`refunds` (`Refund`)** are owned exclusively by the Payment module.
- **Polymorphic Linkage (`serviceType` + `serviceReferenceId`):** Because `serviceReferenceId` is stored as a trimmed `String` (indexed with `serviceType` and `paymentStatus`) rather than a rigid single-collection `ObjectId` ref, one `Payment` schema links cleanly to `UserMembership` (`MEMBERSHIP`) today and future collections (`Donation`, `Vakalatnama`, etc.) without schema changes.
- **Business Entity Ownership:** Inside Membership, `UserMembership` owns its `installments[]` slots (`installments.paymentId` points back to `Payment._id`). Therefore, **Membership** owns installment allocation state and **Payment** owns transaction, gateway, and refund totals.

### 5.3 Payment Status Transition State Machine

Valid transitions enforced by `ALLOWED_TRANSITIONS` and `canTransitionStatus()` in [payment.helper.js](../../backend/modules/payment/utils/payment.helper.js#L3-L10):

```mermaid
stateDiagram-v2
    [*] --> PENDING : "createOnlinePayment"
    [*] --> SUCCESS : "recordOfflinePayment"

    PENDING --> SUCCESS : "verifyOnlinePayment / webhook captured / gateway reconcile"
    PENDING --> FAILED : "Bad verify sig / webhook payment.failed / stale expiry"
    PENDING --> CANCELLED : "cancelPendingPayment"

    FAILED --> SUCCESS : "Valid retry verify / webhook captured / gateway reconcile"
    CANCELLED --> SUCCESS : "Late webhook captured / gateway reconcile ONLY (canTransitionStatus returns false for direct /verify)"

    SUCCESS --> PARTIALLY_REFUNDED : "Partial initiateRefund (refundedAmount < amount)"
    SUCCESS --> REFUNDED : "Full initiateRefund (refundedAmount == amount)"
    PARTIALLY_REFUNDED --> PARTIALLY_REFUNDED : "Subsequent partial refund (< amount)"
    PARTIALLY_REFUNDED --> REFUNDED : "Final partial refund (== amount)"

    REFUNDED --> [*]
```

> **Note on `CANCELLED -> SUCCESS`:** `ALLOWED_TRANSITIONS.CANCELLED` is `[]` (so client-driven `POST /api/v1/payments/verify` rejects cancelled payments with `409 INVALID_STATUS_TRANSITION`). However, `handleRazorpayWebhook` and `reconcilePendingPaymentWithGateway` explicitly permit `allowedStatuses: ["PENDING", "FAILED", "CANCELLED"]` to recover captured funds if a Razorpay payment completed in race with a user cancellation.

### 5.4 Callback Sync Status Lifecycle (`callbackStatus`)

```mermaid
stateDiagram-v2
    [*] --> NOT_APPLICABLE : "No handler registered for serviceType"
    [*] --> PENDING : "Handler registered when Payment created/finalized"
    PENDING --> DELIVERED : "dispatchServiceNotification succeeds"
    PENDING --> FAILED : "Business callback throws (Payment remains SUCCESS)"
    FAILED --> DELIVERED : "Admin calls retryServiceCallback (POST /:id/retry-callback)"
```

---

## 6. Master Complete Payment Lifecycle

The master flowchart below maps the entire end-to-end journey across Online Orders, Checkout UI, Webhooks, Stale Expiry, Pending Resume/Cancel, Offline Counter Recording, Business Callback Delivery, and Partial/Full Refunds.

```mermaid
flowchart TD
    START(["User / Admin Payment Initiation"]) --> PATH{"Channel?"}

    %% OFFLINE BRANCH
    PATH -- "Offline Counter (Admin)" --> OFF_VAL["Validate User, Method (CASH / BANK_TRANSFER / OTHER) & Bank Ref"]
    OFF_VAL --> OFF_DB["Create Payment (SUCCESS, OFFLINE, REC Code) + AuditLog"]
    OFF_DB --> CB_DISPATCH

    %% ONLINE BRANCH
    PATH -- "Online (Razorpay)" --> ORD_SVC["createOnlinePayment -> razorpayService.createOrder via SDK"]
    ORD_SVC --> DB_PEND["Save Payment (PENDING, providerOrderId, expiresAt)"]
    DB_PEND --> CKO["Frontend launchRazorpayCheckout Opens window.Razorpay"]

    CKO -- "Checkout SDK Missing" --> UI_ERR["Invoke onError Banner (Checkout Load Failure)"]
    CKO -- "User Dismisses Modal" --> PEND_STATE["Order Remains PENDING"]
    CKO -- "Customer Completes Payment" --> VERIFY_API["POST /api/v1/payments/verify"]

    PEND_STATE --> ACTION{"Next Event?"}
    ACTION -- "User Clicks Resume" --> RES_REC{"Gateway Reconcile: Already Captured?"}
    RES_REC -- Yes --> FIN_SUC
    RES_REC -- No & Expired --> EXP_FAIL["Mark PENDING -> FAILED (409 ORDER_EXPIRED)"]
    RES_REC -- No & Active --> CKO

    ACTION -- "User Clicks Cancel" --> CAN_REC{"Gateway Reconcile: Already Captured?"}
    CAN_REC -- Yes --> FIN_SUC
    CAN_REC -- No --> CAN_OK["Set Status = CANCELLED"]

    ACTION -- "Stale Read Cleanup (expireStalePendingPayments)" --> EXP_REC{"Gateway Captured?"}
    EXP_REC -- Yes --> FIN_SUC
    EXP_REC -- No --> EXP_FAIL

    VERIFY_API --> SIG_OK{"Signature Valid?"}
    SIG_OK -- No --> MK_FAIL["Update PENDING -> FAILED (400)"]
    SIG_OK -- Yes --> FIN_SUC["finalizeOnlineSuccess: Atomic -> SUCCESS, REC Code, User Notification"]

    RZP_WH["Razorpay Webhook (POST /webhook)"] --> WH_CHK{"Valid rawBody HMAC & Not in webhookEvents?"}
    WH_CHK -- "payment.failed" --> MK_FAIL
    WH_CHK -- "payment.captured / order.paid" --> FIN_SUC

    FIN_SUC --> CB_DISPATCH["dispatchServiceNotification(payment)"]
    CB_DISPATCH --> CB_CHK{"Handler Registered & Succeeds?"}
    CB_CHK -- "No Handler" --> CB_NA["callbackStatus = NOT_APPLICABLE"]
    CB_CHK -- Success --> CB_DEL["callbackStatus = DELIVERED (e.g. Membership Months Marked PAID)"]
    CB_CHK -- Error --> CB_FAIL["callbackStatus = FAILED (Payment Stays SUCCESS; Recover via /retry-callback)"]

    %% REFUND BRANCH
    CB_DEL --> REF_REQ{"Admin Requests Full / Partial Refund?"}
    REF_REQ -- Yes --> REF_RES["Atomic Reserve refundedAmount -> PARTIALLY_REFUNDED / REFUNDED"]
    REF_RES --> REF_GW{"Online RAZORPAY?"}
    REF_GW -- Yes --> RZP_REF["razorpayService.createRefund via SDK (Rollback on 502 Failure)"]
    REF_GW -- No Offline --> REF_REC["Refund.create + AuditLog"]
    RZP_REF --> REF_REC
    REF_REC --> BIZ_REV["Business Module Reverts Entitlement (e.g., Unmarks Paid Months)"]
```

### How Core Entities Relate to Each Other

| Entity | Where Stored | Lifecycle Role |
|---|---|---|
| **Razorpay Order** (`order_*`) | Razorpay Servers + `Payment.providerOrderId` | Short-lived payment intent tied to exact paise amount & currency |
| **Gateway Transaction** (`pay_*`) | Razorpay Servers + `Payment.providerPaymentId` | Authoritative money capture proof; uniquely indexed across `payments` to prevent double claiming |
| **Payment Database Record** | MongoDB `payments` collection (`PAY-*`, `REC-*`) | Immutable original `amount`, `refundedAmount`, canonical timestamps (`receivedAt` / `createdAt`), callback & webhook state |
| **Refund Database Record** | MongoDB `refunds` collection (`RFD-*`) | Append-only audit trail for each partial/full refund tied to `Payment._id` |
| **Business Record** | Feature collection (e.g., `usermemberships`) | Linked via `serviceType` + `serviceReferenceId`; mutated asynchronously or synchronously after financial confirmation |
