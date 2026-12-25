# Centralized Payment Module (`backend/modules/payment`)

Reusable financial transaction engine handling online Razorpay payments, webhooks, offline payment recording (`CASH`, `BANK_TRANSFER`, `OTHER`), full/partial refunds, and payment history across all business modules (`MEMBERSHIP`, `DONATION`, `VAKALATNAMA`, `OTHER`).

## Architecture Rules
1. **Smallest Currency Unit (Integer):** Always pass `amount` and `refundAmount` in integer **paise** (e.g. `₹1,000` = `100000`). Floating-point rupee amounts are rejected.
2. **Strict Decoupling:** Business modules call `paymentService` functions—never import or write `Payment` / `Refund` Mongoose models directly from outside.
3. **Business Logic Stays Outside:** Eligibility, fee calculation, installment schedules, refund eligibility checks, and service status updates belong strictly in the originating business module.

---

## Integration Guide for Business Modules

### 1. Import the Module Facade
```javascript
import { paymentService } from "../payment/index.js";
```

### 2. Subscribe to Verified Payment Completions
Register a handler once when your business module loads. Handlers **must be idempotent** (`payment._id` or `payment.paymentReference` should be stored as a unique key in the business module).

```javascript
paymentService.registerServiceHandler("DONATION", async (payment) => {
  // payment.serviceReferenceId, payment.amount, payment.paymentReference, payment.receiptNumber
  await donationService.markDonationPaid({
    donationId: payment.serviceReferenceId,
    paymentId: payment._id,
    paymentReference: payment.paymentReference,
    amountPaid: payment.amount,
  });
});
```
> **Failure Resilience:** If your handler throws an error after payment verification or webhook capture, `Payment` remains safely saved with `paymentStatus: "SUCCESS"` and `callbackStatus: "FAILED"`. Once fixed, call `paymentService.retryServiceCallback({ paymentId, actorId })` or `POST /api/v1/payments/:id/retry-callback`.

### 3. Online Razorpay Flow
```javascript
// Step A: Business module validates eligibility & computes authoritative amount in paise
const { payment, order } = await paymentService.createOnlinePayment({
  userId,
  amount: 50000, // ₹500 in paise
  serviceType: "DONATION",
  serviceReferenceId: donationId,
  metadata: { campaign: "Library Fund" },
});
// Return { payment, order } to frontend for Razorpay Checkout
```
Verification happens via `POST /api/v1/payments/verify` (calls `paymentService.verifyOnlinePayment(...)`) or asynchronously via Razorpay webhook (`POST /api/v1/payments/webhook`).

### 4. Offline Payment Recording (Cash / Bank Transfer / Other)
```javascript
const { payment } = await paymentService.recordOfflinePayment({
  userId,
  amount: 100000, // ₹1,000 in paise
  serviceType: "MEMBERSHIP",
  serviceReferenceId: membershipId,
  paymentMethod: "CASH", // CASH | BANK_TRANSFER | OTHER
  receivedAt: new Date(),
  transactionReference: null, // required for BANK_TRANSFER, optional for CASH
  recordedBy: adminId,
  remarks: "Membership fee received",
});
```
Offline payments immediately create a `SUCCESS` `Payment` (`paymentProvider: "OFFLINE"`, Razorpay fields `null`) and trigger the registered `serviceType` handler.

### 5. Refunds (Full & Multiple Partial)
Validate refund eligibility in your business module first, then invoke:
```javascript
const { refund, payment } = await paymentService.initiateRefund({
  paymentId,
  refundAmount: 25000, // ₹250 in paise
  reason: "Duplicate fee adjustment",
  // For OFFLINE payments only:
  refundMethod: "CASH", // CASH | BANK_TRANSFER | OTHER (auto RAZORPAY for online payments)
  referenceDetails: "Cash voucher #CV-402",
  requestedBy: adminId,
  processedBy: adminId,
});
```

### 6. Querying & Service Isolation
- `paymentService.getPaymentById({ paymentId, actorUserId, canAccessAll, allowedServiceTypes })`
- `paymentService.getPaymentsByService({ serviceType, serviceReferenceId, paymentStatus, paymentMethod, startDate, endDate, page, limit })`
- `paymentService.getUserPaymentHistory({ userId, serviceType, paymentStatus, paymentMethod, startDate, endDate, page, limit })`
- `paymentService.getRefundHistory({ paymentId, userId, serviceType, refundStatus, page, limit })`
