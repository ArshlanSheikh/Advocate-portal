# Membership Module (`backend/modules/membership`)

Role-based Bar Association membership plan management, automatic enrollment, embedded calendar-month installment schedule inside `UserMembership`, sequential payment allocation, blocking, background + query-time overdue sync, and refund reversal integrated with the centralized `payment` module.

## Architecture (2-Collection Embedded Installments — Approach 1)
- **Models (`models/`):**
  - `Membership`: Admin-created membership plans (`applicableRoles`, `startDate`, `endDate`, `monthlyFee` in paise, server-computed `totalMonths` & `totalAmount`, `paymentDeadline`, `status`).
  - `UserMembership`: Individual enrollment with immutable `membershipSnapshot`, pre-populated embedded `installments[]` (`month`, `year`, `amount`, `status: UNPAID | PAID | OVERDUE`, `paymentId`, `paidAt`), running financial/month counters, `isBlocked` control, and unique `{ membershipId, userId }` index.
- **Overdue Sync (`setInterval` + Read/Write Sync):** `server.js` runs `installmentService.syncAllOverdueStatuses()` hourly, and read/payment services call `syncUserMembershipSummary` / `syncAllOverdueStatuses` so embedded `installments[].status` and `UserMembership.status` remain accurate in MongoDB.
- **Payment Integration:** Registers `"MEMBERSHIP"` handler via `paymentService.registerServiceHandler` at module load; initiates online orders via `paymentService.createOnlinePayment`, offline cash/bank via `paymentService.recordOfflinePayment`, and refunds via `paymentService.initiateRefund` after whole-month eligibility verification.
- **User Lifecycle Hooks:** Triggered automatically on user approval, account activation, and role changes via `enrollmentService.evaluateEligibilityForUser(userId)`.
