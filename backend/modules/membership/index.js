import Membership, { PLAN_STATUSES } from "./models/membership.model.js";
import UserMembership, { USER_MEMBERSHIP_STATUSES } from "./models/userMembership.model.js";
import MembershipInstallment, { INSTALLMENT_STATUSES } from "./models/membershipInstallment.model.js";
import * as membershipService from "./services/membership.service.js";
import * as enrollmentService from "./services/enrollment.service.js";
import * as installmentService from "./services/installment.service.js";
import * as membershipPaymentService from "./services/membershipPayment.service.js";
import * as membershipDashboardService from "./services/membershipDashboard.service.js";
import membershipRoutes from "./routes/membership.routes.js";

// Ensure MEMBERSHIP payment callback is registered whenever the module loads
membershipPaymentService.registerMembershipPaymentCallback();

export {
  Membership,
  UserMembership,
  MembershipInstallment,
  membershipService,
  enrollmentService,
  installmentService,
  membershipPaymentService,
  membershipDashboardService,
  membershipRoutes,
  PLAN_STATUSES,
  USER_MEMBERSHIP_STATUSES,
  INSTALLMENT_STATUSES,
};
