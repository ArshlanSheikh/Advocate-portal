# Membership Module (`backend/modules/membership`)

Role-based Bar Association membership plan management, automatic enrollment, calendar-month installment generation, sequential payment allocation, blocking, overdue detection, and refund reversal integrated with the centralized `payment` module.

## Architecture
- **Models (`models/`):**
  - `Membership`: Admin-created membership plans (`applicableRoles`, `startDate`, `endDate`, `monthlyFee` in paise, server-computed `totalMonths` & `totalAmount`, `paymentDeadline`, `status`).
  - `UserMembership`: Individual enrollment with immutable `membershipSnapshot`, running financial/month counters, `isBlocked` control, and unique `{ membershipId, userId }` index.
  - `MembershipInstallment`: One calendar-month slot per month (`UNPAID | PAID | OVERDUE`) with unique `{ userMembershipId, year, month }` index.
- **Payment Integration:** Registers `"MEMBERSHIP"` handler via `paymentService.registerServiceHandler` at module load; initiates online orders via `paymentService.createOnlinePayment`, offline cash/bank via `paymentService.recordOfflinePayment`, and refunds via `paymentService.initiateRefund` after whole-month eligibility verification.
- **User Lifecycle Hooks:** Triggered automatically on user approval, account activation, and role changes via `enrollmentService.evaluateEligibilityForUser(userId)`.
