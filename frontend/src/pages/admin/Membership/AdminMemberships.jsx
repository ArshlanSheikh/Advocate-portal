import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ROLE_LABELS, USER_PORTAL_ROLES } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { adminService } from "../../../services/adminService.js";
import DataTable from "../../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../../components/common/Modal/Modal.jsx";
import { formatDate, formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import styles from "./MembershipAdmin.module.css";

const EMPTY_PLAN_FORM = {
  name: "",
  description: "",
  applicableRoles: ["ADVOCATE"],
  startDate: "",
  endDate: "",
  paymentDeadline: "",
  monthlyFeeRupees: 500,
};

const computePreviewMonths = (startStr, endStr) => {
  if (!startStr || !endStr) return 0;
  const [sy, sm] = startStr.split("-").map(Number);
  const [ey, em] = endStr.split("-").map(Number);
  if (!sy || !sm || !ey || !em) return 0;
  const diff = (ey - sy) * 12 + (em - sm) + 1;
  return diff > 0 ? diff : 0;
};

const AdminMemberships = () => {
  const { user } = useAuth();
  const canManage = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:manage");
  const canOffline = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:offline_payment");
  const canBlock = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:block");

  const [activeTab, setActiveTab] = useState("users");
  const [banner, setBanner] = useState({ type: "", text: "" });

  // Dashboard Stats
  const { data: dashData, refetch: refetchDash } = useFetch(
    (signal) => adminService.getMembershipDashboard(signal),
    []
  );
  const stats = dashData?.stats || {};

  // Plans Tab State
  const [planStatusFilter, setPlanStatusFilter] = useState("ALL");
  const [planPage, setPlanPage] = useState(1);
  const {
    data: plansData,
    loading: plansLoading,
    error: plansError,
    refetch: refetchPlans,
  } = useFetch(
    (signal) =>
      adminService.getMembershipPlans(
        { status: planStatusFilter, page: planPage, limit: 15 },
        signal
      ),
    [planStatusFilter, planPage]
  );
  const plans = plansData?.plans || [];

  // Enrolled Users Tab State
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("ALL");
  const [userRoleFilter, setUserRoleFilter] = useState("ALL");
  const [userPlanFilter, setUserPlanFilter] = useState("ALL");
  const [userPage, setUserPage] = useState(1);
  const debouncedSearch = useDebounce(userSearch, 300);

  const {
    data: enrolledData,
    loading: enrolledLoading,
    error: enrolledError,
    refetch: refetchEnrolled,
  } = useFetch(
    (signal) =>
      adminService.getEnrolledMemberships(
        {
          search: debouncedSearch,
          status: userStatusFilter,
          role: userRoleFilter,
          membershipId: userPlanFilter,
          page: userPage,
          limit: 15,
        },
        signal
      ),
    [debouncedSearch, userStatusFilter, userRoleFilter, userPlanFilter, userPage]
  );
  const enrollments = enrolledData?.enrollments || [];

  // Create / Edit Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);
  const [savingPlan, setSavingPlan] = useState(false);

  // Plan Detail Modal
  const [planDetail, setPlanDetail] = useState(null);

  // Quick Offline Payment Modal
  const [offlineTarget, setOfflineTarget] = useState(null);
  const [offlineForm, setOfflineForm] = useState({
    monthsCount: 1,
    paymentMethod: "CASH",
    receivedAt: new Date().toISOString().slice(0, 10),
    transactionReference: "",
    remarks: "",
  });
  const [savingOffline, setSavingOffline] = useState(false);

  // Block Modal
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState("");
  const [savingBlock, setSavingBlock] = useState(false);

  const previewMonths = useMemo(
    () => computePreviewMonths(planForm.startDate, planForm.endDate),
    [planForm.startDate, planForm.endDate]
  );
  const previewTotalRupees = previewMonths * (Number(planForm.monthlyFeeRupees) || 0);

  const refreshAll = () => {
    refetchDash();
    refetchPlans();
    refetchEnrolled();
  };

  const openCreatePlan = () => {
    setEditingPlanId(null);
    setPlanForm(EMPTY_PLAN_FORM);
    setPlanModalOpen(true);
  };

  const openEditPlan = (plan) => {
    setEditingPlanId(plan._id);
    setPlanForm({
      name: plan.name || "",
      description: plan.description || "",
      applicableRoles: Array.isArray(plan.applicableRoles) ? plan.applicableRoles : ["ADVOCATE"],
      startDate: plan.startDate ? new Date(plan.startDate).toISOString().slice(0, 10) : "",
      endDate: plan.endDate ? new Date(plan.endDate).toISOString().slice(0, 10) : "",
      paymentDeadline: plan.paymentDeadline
        ? new Date(plan.paymentDeadline).toISOString().slice(0, 10)
        : "",
      monthlyFeeRupees: Math.round(Number(plan.monthlyFee || 0) / 100),
    });
    setPlanModalOpen(true);
  };

  const toggleRole = (role) => {
    setPlanForm((prev) => {
      const exists = prev.applicableRoles.includes(role);
      const next = exists
        ? prev.applicableRoles.filter((r) => r !== role)
        : [...prev.applicableRoles, role];
      return { ...prev, applicableRoles: next };
    });
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    setSavingPlan(true);
    setBanner({ type: "", text: "" });
    try {
      const payload = {
        name: planForm.name.trim(),
        description: planForm.description.trim(),
        applicableRoles: planForm.applicableRoles,
        startDate: planForm.startDate,
        endDate: planForm.endDate,
        paymentDeadline: planForm.paymentDeadline || planForm.endDate,
        monthlyFee: Math.round(Number(planForm.monthlyFeeRupees) * 100),
      };

      if (editingPlanId) {
        const res = await adminService.updateMembershipPlan(editingPlanId, payload);
        setBanner({
          type: "ok",
          text: `Plan updated (${res.enrollmentSummary?.enrolledCount ?? 0} newly eligible user(s) enrolled).`,
        });
      } else {
        const res = await adminService.createMembershipPlan(payload);
        setBanner({
          type: "ok",
          text: `Membership plan created and ${res.enrollmentSummary?.enrolledCount ?? 0} eligible user(s) enrolled automatically.`,
        });
      }
      setPlanModalOpen(false);
      refreshAll();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save membership plan." });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanStatus = async (plan) => {
    setBanner({ type: "", text: "" });
    try {
      const nextActive = plan.status === "INACTIVE";
      const res = await adminService.setMembershipPlanStatus(plan._id, { active: nextActive });
      setBanner({
        type: "ok",
        text: `Plan "${plan.name}" is now ${res.plan?.status}.`,
      });
      refreshAll();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to update plan status." });
    }
  };

  const openPlanDetails = async (planId) => {
    try {
      const res = await adminService.getMembershipPlanDetail(planId);
      setPlanDetail(res);
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to load plan details." });
    }
  };

  const handleOfflineSubmit = async (e) => {
    e.preventDefault();
    if (!offlineTarget) return;
    setSavingOffline(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await adminService.recordOfflineMembershipPayment(offlineTarget._id, {
        monthsCount: Number(offlineForm.monthsCount),
        paymentMethod: offlineForm.paymentMethod,
        receivedAt: offlineForm.receivedAt,
        transactionReference: offlineForm.transactionReference.trim() || null,
        remarks: offlineForm.remarks.trim(),
      });
      setBanner({
        type: "ok",
        text: `Recorded ${offlineForm.paymentMethod} payment (${res.payment?.paymentReference}) for ${offlineTarget.userId?.fullName}.`,
      });
      setOfflineTarget(null);
      refreshAll();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to record offline payment." });
    } finally {
      setSavingOffline(false);
    }
  };

  const handleBlockConfirm = async (e) => {
    e.preventDefault();
    if (!blockTarget) return;
    setSavingBlock(true);
    setBanner({ type: "", text: "" });
    try {
      await adminService.blockUserMembership(blockTarget._id, { reason: blockReason.trim() });
      setBanner({ type: "ok", text: `Blocked membership for ${blockTarget.userId?.fullName}.` });
      setBlockTarget(null);
      setBlockReason("");
      refreshAll();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to block membership." });
    } finally {
      setSavingBlock(false);
    }
  };

  const handleUnblock = async (um) => {
    setBanner({ type: "", text: "" });
    try {
      await adminService.unblockUserMembership(um._id);
      setBanner({ type: "ok", text: `Unblocked membership for ${um.userId?.fullName}.` });
      refreshAll();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to unblock membership." });
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <div>
          <span className={styles.headerEyebrow}>Membership Governance &amp; Dues</span>
          <h1>Membership Management</h1>
          <p>
            Configure role-based membership plans, monitor automatic enrollments, track monthly dues,
            and record offline counter/bank payments.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === "users" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setActiveTab("users")}
          >
            Enrolled Users ({stats.totalEnrollments ?? 0})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === "plans" ? "btn-primary" : "btn-outline"}`}
            onClick={() => setActiveTab("plans")}
          >
            Membership Plans ({stats.totalMembershipPlans ?? 0})
          </button>
          {canManage && (
            <button type="button" className="btn btn-sm btn-primary" onClick={openCreatePlan}>
              + Create Membership Plan
            </button>
          )}
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {/* A. Membership Admin Dashboard KPIs */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Membership Plans</span>
          <strong className={styles.kpiValue}>{stats.totalMembershipPlans ?? 0}</strong>
          <span className={styles.kpiSub}>Active &amp; historical</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Enrolled Users</span>
          <strong className={styles.kpiValue}>{stats.totalEnrolledUsers ?? 0}</strong>
          <span className={styles.kpiSub}>{stats.totalEnrollments ?? 0} total enrollments</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Active Memberships</span>
          <strong className={styles.kpiValue}>{stats.activeMemberships ?? 0}</strong>
          <span className={styles.kpiSub}>In good standing</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Overdue Memberships</span>
          <strong className={styles.kpiValue}>{stats.overdueMemberships ?? 0}</strong>
          <span className={styles.kpiSub}>Blocked: {stats.blockedMemberships ?? 0}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Completed Memberships</span>
          <strong className={styles.kpiValue}>{stats.completedMemberships ?? 0}</strong>
          <span className={styles.kpiSub}>100% paid</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Expected Amount</span>
          <strong className={styles.kpiValue}>{formatPaise(stats.totalExpectedAmount ?? 0)}</strong>
          <span className={styles.kpiSub}>Across enrollments</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Collected Amount</span>
          <strong className={styles.kpiValue}>{formatPaise(stats.totalCollectedAmount ?? 0)}</strong>
          <span className={styles.kpiSub}>Verified &amp; offline</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Outstanding Amount</span>
          <strong className={styles.kpiValue}>{formatPaise(stats.totalOutstandingAmount ?? 0)}</strong>
          <span className={styles.kpiSub}>Pending dues</span>
        </div>
      </div>

      {/* C. Enrolled Users */}
      {activeTab === "users" && (
        <section className={styles.panel}>
          <div className={styles.toolbar}>
            <h2 className={styles.panelTitle} style={{ margin: 0 }}>Enrolled Users</h2>
            <div className={styles.filterRow}>
              <input
                type="search"
                className="field"
                style={{ width: 220 }}
                placeholder="Search user name, email, plan..."
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
              />
              <select
                className="field"
                style={{ width: 150 }}
                value={userStatusFilter}
                onChange={(e) => {
                  setUserStatusFilter(e.target.value);
                  setUserPage(1);
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="OVERDUE">OVERDUE</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
              <select
                className="field"
                style={{ width: 145 }}
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUserPage(1);
                }}
              >
                <option value="ALL">All Roles</option>
                {USER_PORTAL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r] || r}
                  </option>
                ))}
              </select>
              <select
                className="field"
                style={{ width: 185 }}
                value={userPlanFilter}
                onChange={(e) => {
                  setUserPlanFilter(e.target.value);
                  setUserPage(1);
                }}
              >
                <option value="ALL">All Membership Plans</option>
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DataTable
            loading={enrolledLoading}
            error={enrolledError}
            rows={enrollments}
            page={enrolledData?.page || 1}
            totalPages={enrolledData?.totalPages || 1}
            onPageChange={setUserPage}
            emptyTitle="No enrolled users yet"
            emptyMessage="Create an active membership plan to auto-enroll eligible approved users."
            columns={[
              {
                key: "user",
                header: "User",
                render: (row) => (
                  <div>
                    <strong>{row.userId?.fullName || "—"}</strong>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {ROLE_LABELS[row.userId?.role] || row.userId?.role} &bull; {row.userId?.email}
                    </div>
                  </div>
                ),
              },
              {
                key: "membership",
                header: "Membership",
                render: (row) => (
                  <div>
                    <strong>{row.membershipSnapshot?.name}</strong>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {row.paidMonths}/{row.totalMonths} months &bull; Deadline{" "}
                      {formatDate(row.membershipSnapshot?.paymentDeadline)}
                    </div>
                  </div>
                ),
              },
              {
                key: "totalFee",
                header: "Total Fee",
                render: (row) => <strong>{formatPaise(row.membershipSnapshot?.totalAmount)}</strong>,
              },
              {
                key: "paid",
                header: "Paid",
                render: (row) => formatPaise(row.totalPaid),
              },
              {
                key: "remaining",
                header: "Remaining",
                render: (row) => <strong>{formatPaise(row.remainingAmount)}</strong>,
              },
              {
                key: "status",
                header: "Status",
                render: (row) => (
                  <span className={`status-pill status-pill--${getStatusVariant(row.status)}`}>
                    {row.status}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (row) => (
                  <div className={styles.actionsCell}>
                    <Link
                      to={`/admin/memberships/users/${row._id}`}
                      className="btn btn-sm btn-outline"
                    >
                      View Details
                    </Link>
                    {canOffline && !row.isBlocked && row.unpaidMonths > 0 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          setOfflineTarget(row);
                          setOfflineForm({
                            monthsCount: 1,
                            paymentMethod: "CASH",
                            receivedAt: new Date().toISOString().slice(0, 10),
                            transactionReference: "",
                            remarks: "",
                          });
                        }}
                      >
                        Record Offline
                      </button>
                    )}
                    {canBlock &&
                      (row.isBlocked ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => handleUnblock(row)}
                        >
                          Unblock
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => {
                            setBlockTarget(row);
                            setBlockReason("");
                          }}
                        >
                          Block
                        </button>
                      ))}
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}

      {/* B. Membership Plans */}
      {activeTab === "plans" && (
        <section className={styles.panel}>
          <div className={styles.toolbar}>
            <h2 className={styles.panelTitle} style={{ margin: 0 }}>Membership Plans</h2>
            <select
              className="field"
              style={{ width: 160 }}
              value={planStatusFilter}
              onChange={(e) => {
                setPlanStatusFilter(e.target.value);
                setPlanPage(1);
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="UPCOMING">UPCOMING</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="EXPIRED">EXPIRED</option>
            </select>
          </div>

          <DataTable
            loading={plansLoading}
            error={plansError}
            rows={plans}
            page={plansData?.page || 1}
            totalPages={plansData?.totalPages || 1}
            onPageChange={setPlanPage}
            emptyTitle="No membership plans configured"
            columns={[
              {
                key: "name",
                header: "Membership Plan",
                render: (p) => (
                  <div>
                    <strong>{p.name}</strong>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.description || "—"}</div>
                  </div>
                ),
              },
              {
                key: "roles",
                header: "Applicable Roles",
                render: (p) => (p.applicableRoles || []).map((r) => ROLE_LABELS[r] || r).join(", "),
              },
              {
                key: "dates",
                header: "Validity & Deadline",
                render: (p) => (
                  <div style={{ fontSize: 12.5 }}>
                    <div>
                      {formatDate(p.startDate)} &ndash; {formatDate(p.endDate)}
                    </div>
                    <div style={{ color: "var(--muted)" }}>
                      Deadline: {formatDate(p.paymentDeadline)}
                    </div>
                  </div>
                ),
              },
              {
                key: "fee",
                header: "Fee & Months",
                render: (p) => (
                  <div>
                    <strong>{formatPaise(p.monthlyFee)}</strong> / mo × {p.totalMonths} mo
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Total: {formatPaise(p.totalAmount)}
                    </div>
                  </div>
                ),
              },
              {
                key: "enrolled",
                header: "Enrolled",
                render: (p) => (
                  <div>
                    <strong>{p.enrolledCount ?? 0}</strong>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Collected: {formatPaise(p.collectedAmount ?? 0)}
                    </div>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (p) => (
                  <span className={`status-pill status-pill--${getStatusVariant(p.status)}`}>
                    {p.status}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (p) => (
                  <div className={styles.actionsCell}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => openPlanDetails(p._id)}
                    >
                      Details
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => openEditPlan(p)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => handleTogglePlanStatus(p)}
                        >
                          {p.status === "INACTIVE" ? "Activate" : "Deactivate"}
                        </button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}

      {/* Create / Edit Plan Modal */}
      <Modal
        isOpen={planModalOpen}
        onClose={() => !savingPlan && setPlanModalOpen(false)}
        title={editingPlanId ? "Edit Membership Plan" : "Create Membership Plan"}
      >
        <form onSubmit={handleSavePlan} className={styles.formGrid}>
          <div className={styles.labelGroup}>
            <label>Membership Name</label>
            <input
              className="field"
              value={planForm.name}
              onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., Annual Advocate Bar Membership 2027"
              required
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Description</label>
            <textarea
              className="field"
              rows={2}
              value={planForm.description}
              onChange={(e) => setPlanForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Applicable User Roles</label>
            <div className={styles.rolesCheckGroup}>
              {USER_PORTAL_ROLES.map((r) => (
                <label key={r} className={styles.roleCheckbox}>
                  <input
                    type="checkbox"
                    checked={planForm.applicableRoles.includes(r)}
                    onChange={() => toggleRole(r)}
                  />
                  {ROLE_LABELS[r] || r}
                </label>
              ))}
            </div>
          </div>
          <div className={styles.formRow}>
            <div className={styles.labelGroup}>
              <label>Start Date</label>
              <input
                type="date"
                className="field"
                value={planForm.startDate}
                onChange={(e) => setPlanForm((f) => ({ ...f, startDate: e.target.value }))}
                required
              />
            </div>
            <div className={styles.labelGroup}>
              <label>End Date</label>
              <input
                type="date"
                className="field"
                value={planForm.endDate}
                onChange={(e) =>
                  setPlanForm((f) => ({
                    ...f,
                    endDate: e.target.value,
                    paymentDeadline: f.paymentDeadline || e.target.value,
                  }))
                }
                required
              />
            </div>
          </div>
          <div className={styles.formRow}>
            <div className={styles.labelGroup}>
              <label>Monthly Fee (INR)</label>
              <input
                type="number"
                min={1}
                step="1"
                className="field"
                value={planForm.monthlyFeeRupees}
                onChange={(e) => setPlanForm((f) => ({ ...f, monthlyFeeRupees: e.target.value }))}
                required
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Payment Completion Deadline</label>
              <input
                type="date"
                className="field"
                value={planForm.paymentDeadline}
                onChange={(e) => setPlanForm((f) => ({ ...f, paymentDeadline: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.previewSummary}>
            Auto-calculated Duration: <strong>{previewMonths} calendar month(s)</strong> &bull; Total
            Payable: <strong>₹{previewTotalRupees.toLocaleString("en-IN")}</strong>
            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>
              Existing enrollments keep their original fee snapshot if you edit an existing plan later.
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingPlan}>
            {savingPlan ? "Saving & Enrolling Eligible Users..." : "Save Membership Plan"}
          </button>
        </form>
      </Modal>

      {/* Plan Details Modal */}
      <Modal
        isOpen={Boolean(planDetail)}
        onClose={() => setPlanDetail(null)}
        title={`Plan Details — ${planDetail?.plan?.name || ""}`}
      >
        {planDetail?.plan && (
          <div className={styles.infoList}>
            <div><strong>Name:</strong> {planDetail.plan.name}</div>
            <div><strong>Description:</strong> {planDetail.plan.description || "—"}</div>
            <div>
              <strong>Applicable Roles:</strong>{" "}
              {(planDetail.plan.applicableRoles || []).map((r) => ROLE_LABELS[r] || r).join(", ")}
            </div>
            <div>
              <strong>Period:</strong> {formatDate(planDetail.plan.startDate)} &ndash;{" "}
              {formatDate(planDetail.plan.endDate)} ({planDetail.plan.totalMonths} calendar months)
            </div>
            <div>
              <strong>Monthly Fee:</strong> {formatPaise(planDetail.plan.monthlyFee)} &bull;{" "}
              <strong>Total Amount:</strong> {formatPaise(planDetail.plan.totalAmount)}
            </div>
            <div><strong>Payment Deadline:</strong> {formatDate(planDetail.plan.paymentDeadline)}</div>
            <div><strong>Status:</strong> {planDetail.plan.status}</div>
            <hr />
            <div>
              <strong>Enrolled Users:</strong> {planDetail.stats?.enrolledCount ?? 0} &bull;{" "}
              <strong>Completed:</strong> {planDetail.stats?.completedCount ?? 0} &bull;{" "}
              <strong>Overdue:</strong> {planDetail.stats?.overdueCount ?? 0} &bull;{" "}
              <strong>Blocked:</strong> {planDetail.stats?.blockedCount ?? 0}
            </div>
            <div>
              <strong>Collected:</strong> {formatPaise(planDetail.stats?.collectedAmount ?? 0)} &bull;{" "}
              <strong>Outstanding:</strong> {formatPaise(planDetail.stats?.outstandingAmount ?? 0)}
            </div>
          </div>
        )}
      </Modal>

      {/* Quick Offline Payment Modal */}
      <Modal
        isOpen={Boolean(offlineTarget)}
        onClose={() => !savingOffline && setOfflineTarget(null)}
        title={`Record Offline Payment — ${offlineTarget?.userId?.fullName || ""}`}
      >
        {offlineTarget && (
          <form onSubmit={handleOfflineSubmit} className={styles.formGrid}>
            <div className={styles.previewSummary}>
              <strong>{offlineTarget.membershipSnapshot?.name}</strong> &bull; Monthly Fee:{" "}
              <strong>{formatPaise(offlineTarget.membershipSnapshot?.monthlyFee)}</strong> &bull; Unpaid:{" "}
              <strong>{offlineTarget.unpaidMonths} month(s)</strong>
            </div>
            <div className={styles.formRow}>
              <div className={styles.labelGroup}>
                <label>Months to Pay</label>
                <select
                  className="field"
                  value={offlineForm.monthsCount}
                  onChange={(e) => setOfflineForm((f) => ({ ...f, monthsCount: Number(e.target.value) }))}
                >
                  {Array.from({ length: offlineTarget.unpaidMonths }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} Month{n > 1 ? "s" : ""} —{" "}
                      {formatPaise(n * (offlineTarget.membershipSnapshot?.monthlyFee || 0))}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.labelGroup}>
                <label>Payment Method</label>
                <select
                  className="field"
                  value={offlineForm.paymentMethod}
                  onChange={(e) => setOfflineForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                >
                  <option value="CASH">CASH</option>
                  <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>
            </div>
            <div className={styles.formRow}>
              <div className={styles.labelGroup}>
                <label>Actual Received Date</label>
                <input
                  type="date"
                  className="field"
                  value={offlineForm.receivedAt}
                  onChange={(e) => setOfflineForm((f) => ({ ...f, receivedAt: e.target.value }))}
                  required
                />
              </div>
              <div className={styles.labelGroup}>
                <label>
                  Transaction Reference{" "}
                  {offlineForm.paymentMethod === "BANK_TRANSFER" ? "(Required)" : "(Optional)"}
                </label>
                <input
                  className="field"
                  value={offlineForm.transactionReference}
                  onChange={(e) =>
                    setOfflineForm((f) => ({ ...f, transactionReference: e.target.value }))
                  }
                  placeholder={offlineForm.paymentMethod === "CASH" ? "Optional voucher no." : "UTR / Cheque No."}
                  required={offlineForm.paymentMethod === "BANK_TRANSFER"}
                />
              </div>
            </div>
            <div className={styles.labelGroup}>
              <label>Remarks</label>
              <input
                className="field"
                value={offlineForm.remarks}
                onChange={(e) => setOfflineForm((f) => ({ ...f, remarks: e.target.value }))}
                placeholder="Cash received at Bar office counter"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingOffline}>
              {savingOffline ? "Recording & Allocating..." : "Record Payment & Allocate Months"}
            </button>
          </form>
        )}
      </Modal>

      {/* Block Membership Modal */}
      <Modal
        isOpen={Boolean(blockTarget)}
        onClose={() => !savingBlock && setBlockTarget(null)}
        title={`Block Membership — ${blockTarget?.userId?.fullName || ""}`}
      >
        {blockTarget && (
          <form onSubmit={handleBlockConfirm} className={styles.formGrid}>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              Blocking prevents new payments for <strong>{blockTarget.membershipSnapshot?.name}</strong> while
              preserving all existing paid installments and payment history.
            </p>
            <div className={styles.labelGroup}>
              <label>Block Reason</label>
              <textarea
                className="field"
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Specify reason for blocking membership payments..."
                required
              />
            </div>
            <button type="submit" className="btn btn-danger" disabled={savingBlock}>
              {savingBlock ? "Blocking..." : "Confirm Block"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default AdminMemberships;
