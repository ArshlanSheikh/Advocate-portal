import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ROLE_LABELS } from "../../../constants/roles.js";
import { useAuth } from "../../../hooks/useAuth.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { adminService } from "../../../services/adminService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Modal from "../../../components/common/Modal/Modal.jsx";
import PaymentReceiptModal from "../../../components/common/PaymentReceiptModal/PaymentReceiptModal.jsx";
import { formatDate, formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import styles from "./MembershipAdmin.module.css";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const AdminMembershipDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const canOffline = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:offline_payment");
  const canBlock = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:block");
  const canRefund = user?.role === "SUPER_ADMIN" || user?.permissions?.includes("membership:refund");

  const { data, loading, error, refetch } = useFetch(
    (signal) => adminService.getEnrolledMembershipDetail(id, signal),
    [id]
  );

  const [banner, setBanner] = useState({ type: "", text: "" });
  const [receipt, setReceipt] = useState(null);

  // Offline Payment Modal
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    monthsCount: 1,
    paymentMethod: "CASH",
    receivedAt: new Date().toISOString().slice(0, 10),
    transactionReference: "",
    remarks: "",
  });
  const [savingOffline, setSavingOffline] = useState(false);

  // Block Modal
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [savingBlock, setSavingBlock] = useState(false);

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundForm, setRefundForm] = useState({
    refundMonths: 1,
    reason: "",
    refundMethod: "CASH",
    referenceDetails: "",
  });
  const [savingRefund, setSavingRefund] = useState(false);

  if (loading) return <Loader label="Loading user membership details..." />;
  if (error || !data?.userMembership) {
    return <EmptyState title="Unable to load membership details" message={error || "Record not found"} />;
  }

  const { userMembership: um, profile, installments = [], overdueMonthsCount = 0, payments = [], refunds = [] } = data;
  const snap = um.membershipSnapshot || {};
  const monthlyFee = snap.monthlyFee || 0;

  const handleOpenReceipt = async (paymentId) => {
    try {
      const res = await adminService.getPaymentById(paymentId);
      setReceipt(res.payment);
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to fetch payment receipt." });
    }
  };

  const handleOfflineSubmit = async (e) => {
    e.preventDefault();
    setSavingOffline(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await adminService.recordOfflineMembershipPayment(um._id, {
        monthsCount: Number(offlineForm.monthsCount),
        paymentMethod: offlineForm.paymentMethod,
        receivedAt: offlineForm.receivedAt,
        transactionReference: offlineForm.transactionReference.trim() || null,
        remarks: offlineForm.remarks.trim(),
      });
      setBanner({
        type: "ok",
        text: `Recorded ${offlineForm.paymentMethod} payment (${res.payment?.paymentReference}) and allocated months.`,
      });
      setOfflineOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to record offline payment." });
    } finally {
      setSavingOffline(false);
    }
  };

  const handleBlock = async (e) => {
    e.preventDefault();
    setSavingBlock(true);
    setBanner({ type: "", text: "" });
    try {
      await adminService.blockUserMembership(um._id, { reason: blockReason.trim() });
      setBanner({ type: "ok", text: "Membership blocked." });
      setBlockOpen(false);
      setBlockReason("");
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to block membership." });
    } finally {
      setSavingBlock(false);
    }
  };

  const handleUnblock = async () => {
    setBanner({ type: "", text: "" });
    try {
      await adminService.unblockUserMembership(um._id);
      setBanner({ type: "ok", text: "Membership unblocked and status synchronized." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to unblock membership." });
    }
  };

  const openRefundModal = (payment) => {
    const linkedCount = installments.filter(
      (i) => i.status === "PAID" && String(i.paymentId) === String(payment._id)
    ).length;
    setRefundTarget({ payment, maxMonths: linkedCount });
    setRefundForm({
      refundMonths: 1,
      reason: "",
      refundMethod: payment.paymentProvider === "RAZORPAY" ? "RAZORPAY" : payment.paymentMethod,
      referenceDetails: "",
    });
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSavingRefund(true);
    setBanner({ type: "", text: "" });
    try {
      const refundAmount = Number(refundForm.refundMonths) * monthlyFee;
      const res = await adminService.refundUserMembership(um._id, {
        paymentId: refundTarget.payment._id,
        refundAmount,
        reason: refundForm.reason.trim(),
        refundMethod: refundForm.refundMethod,
        referenceDetails: refundForm.referenceDetails.trim(),
      });
      setBanner({
        type: "ok",
        text: `Refund ${res.refund?.refundReference} processed (${formatPaise(refundAmount)}) and ${res.revertedInstallments?.length || 0} month(s) reverted.`,
      });
      setRefundTarget(null);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to process refund." });
    } finally {
      setSavingRefund(false);
    }
  };

  return (
    <div>
      <div className={styles.header}>
        <div>
          <Link to={PATHS.ADMIN_MEMBERSHIPS} style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)" }}>
            &larr; Back to Membership Management
          </Link>
          <h1 style={{ marginTop: 6 }}>{um.userId?.fullName} — {snap.name}</h1>
          <p>
            {ROLE_LABELS[um.userId?.role] || um.userId?.role} &bull; {um.userId?.email} &bull;{" "}
            <span className={`status-pill status-pill--${getStatusVariant(um.status)}`}>{um.status}</span>
          </p>
        </div>
        <div className={styles.headerActions}>
          {canOffline && !um.isBlocked && um.unpaidMonths > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => setOfflineOpen(true)}
            >
              + Record Offline Payment
            </button>
          )}
          {canBlock &&
            (um.isBlocked ? (
              <button type="button" className="btn btn-sm btn-outline" onClick={handleUnblock}>
                Unblock Membership
              </button>
            ) : (
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setBlockOpen(true)}>
                Block Membership
              </button>
            ))}
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {um.isBlocked && (
        <div className={styles.blockAlert}>
          <strong>Membership Blocked:</strong> {um.blockReason || "Payments disabled by administration."}{" "}
          {um.blockedAt ? `(${formatDate(um.blockedAt)})` : ""}
        </div>
      )}

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Payable</span>
          <strong className={styles.kpiValue}>{formatPaise(snap.totalAmount)}</strong>
          <span className={styles.kpiSub}>{um.totalMonths} months × {formatPaise(monthlyFee)}</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Total Paid</span>
          <strong className={styles.kpiValue}>{formatPaise(um.totalPaid)}</strong>
          <span className={styles.kpiSub}>{um.paidMonths} paid month(s)</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Remaining Amount</span>
          <strong className={styles.kpiValue}>{formatPaise(um.remainingAmount)}</strong>
          <span className={styles.kpiSub}>{um.unpaidMonths} unpaid • {overdueMonthsCount} overdue</span>
        </div>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Payment Deadline</span>
          <strong className={styles.kpiValue}>{formatDate(snap.paymentDeadline)}</strong>
          <span className={styles.kpiSub}>
            {formatDate(snap.startDate)} &ndash; {formatDate(snap.endDate)}
          </span>
        </div>
      </div>

      <div className={styles.detailGrid}>
        <section className={styles.panel} style={{ marginBottom: 0 }}>
          <h2 className={styles.panelTitle}>User Information</h2>
          <div className={styles.infoList}>
            <div><strong>Full Name:</strong> {um.userId?.fullName}</div>
            <div><strong>Role:</strong> {ROLE_LABELS[um.userId?.role] || um.userId?.role}</div>
            <div><strong>Email:</strong> {um.userId?.email}</div>
            <div><strong>Mobile:</strong> {um.userId?.mobile}</div>
            <div><strong>Account Status:</strong> {um.userId?.accountStatus}</div>
            {profile?.enrollmentNumber && (
              <div><strong>Bar Enrollment #:</strong> {profile.enrollmentNumber}</div>
            )}
          </div>
        </section>

        <section className={styles.panel} style={{ marginBottom: 0 }}>
          <h2 className={styles.panelTitle}>Enrolled Snapshot Terms</h2>
          <div className={styles.infoList}>
            <div><strong>Plan Name:</strong> {snap.name}</div>
            <div><strong>Enrolled As:</strong> {ROLE_LABELS[snap.applicableRole] || snap.applicableRole}</div>
            <div><strong>Monthly Fee (Locked):</strong> {formatPaise(snap.monthlyFee)}</div>
            <div><strong>Duration:</strong> {snap.totalMonths} calendar months</div>
            <div><strong>Enrolled On:</strong> {formatDate(um.enrolledAt)}</div>
            <div><strong>Paid / Unpaid / Overdue:</strong> {um.paidMonths} / {um.unpaidMonths} / {overdueMonthsCount}</div>
          </div>
        </section>
      </div>

      <section className={styles.panel} style={{ marginTop: 18 }}>
        <h2 className={styles.panelTitle}>Monthly Installment Allocation</h2>
        <div className={styles.legendRow}>
          <span className={styles.legendItem}><i className={styles.swatchPaid} /> Paid</span>
          <span className={styles.legendItem}><i className={styles.swatchUnpaid} /> Unpaid</span>
          <span className={styles.legendItem}><i className={styles.swatchOverdue} /> Overdue</span>
        </div>
        <div className={styles.monthGrid}>
          {installments.map((inst) => {
            const cls =
              inst.status === "PAID"
                ? styles.monthPaid
                : inst.status === "OVERDUE"
                ? styles.monthOverdue
                : styles.monthUnpaid;
            return (
              <div key={inst._id} className={`${styles.monthBox} ${cls}`}>
                <div className={styles.monthTitle}>
                  {SHORT_MONTHS[(inst.month - 1) % 12]} {inst.year}
                </div>
                <div className={styles.monthMeta}>{formatPaise(inst.amount)}</div>
                <div className={styles.monthMeta}>{inst.status}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={styles.panel}>
        <h2 className={styles.panelTitle}>Payment History &amp; Receipts</h2>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" message="Online or offline payments for this membership appear here." />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left" }}>
                  <th style={{ padding: "8px 6px" }}>Payment Ref</th>
                  <th style={{ padding: "8px 6px" }}>Date</th>
                  <th style={{ padding: "8px 6px" }}>Method</th>
                  <th style={{ padding: "8px 6px" }}>Amount</th>
                  <th style={{ padding: "8px 6px" }}>Months</th>
                  <th style={{ padding: "8px 6px" }}>Status</th>
                  <th style={{ padding: "8px 6px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const linkedCount = installments.filter(
                    (i) => i.status === "PAID" && String(i.paymentId) === String(p._id)
                  ).length;
                  const canRefundThis =
                    canRefund &&
                    ["SUCCESS", "PARTIALLY_REFUNDED"].includes(p.paymentStatus) &&
                    linkedCount > 0;
                  return (
                    <tr key={p._id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "8px 6px" }}>
                        <strong>{p.paymentReference}</strong>
                        <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{p.receiptNumber || "—"}</div>
                      </td>
                      <td style={{ padding: "8px 6px" }}>{formatDate(p.receivedAt || p.createdAt)}</td>
                      <td style={{ padding: "8px 6px" }}>
                        {p.paymentMethod} ({p.paymentProvider})
                      </td>
                      <td style={{ padding: "8px 6px" }}>
                        <strong>{formatPaise(p.amount)}</strong>
                        {p.refundedAmount > 0 && (
                          <div style={{ fontSize: 11.5, color: "var(--red)" }}>
                            Refunded: {formatPaise(p.refundedAmount)}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "8px 6px" }}>
                        {p.metadata?.targetMonths?.join(", ") || `${p.metadata?.monthsCount || "—"} mo`}
                      </td>
                      <td style={{ padding: "8px 6px" }}>
                        <span className={`status-pill status-pill--${getStatusVariant(p.paymentStatus)}`}>
                          {p.paymentStatus}
                        </span>
                      </td>
                      <td style={{ padding: "8px 6px" }}>
                        <div className={styles.actionsCell}>
                          {p.paymentStatus !== "PENDING" && p.paymentStatus !== "CANCELLED" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => handleOpenReceipt(p._id)}
                            >
                              Receipt
                            </button>
                          )}
                          {canRefundThis && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => openRefundModal(p)}
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {refunds.length > 0 && (
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>Refund History</h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line)", textAlign: "left" }}>
                  <th style={{ padding: "7px 6px" }}>Refund Ref</th>
                  <th style={{ padding: "7px 6px" }}>Date</th>
                  <th style={{ padding: "7px 6px" }}>Amount</th>
                  <th style={{ padding: "7px 6px" }}>Method</th>
                  <th style={{ padding: "7px 6px" }}>Reason</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((rf) => (
                  <tr key={rf._id} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "7px 6px" }}><strong>{rf.refundReference}</strong></td>
                    <td style={{ padding: "7px 6px" }}>{formatDate(rf.processedAt || rf.createdAt)}</td>
                    <td style={{ padding: "7px 6px" }}>{formatPaise(rf.refundAmount)}</td>
                    <td style={{ padding: "7px 6px" }}>{rf.refundMethod}</td>
                    <td style={{ padding: "7px 6px" }}>{rf.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Offline Payment Modal */}
      <Modal
        isOpen={offlineOpen}
        onClose={() => !savingOffline && setOfflineOpen(false)}
        title="Record Offline Membership Payment"
      >
        <form onSubmit={handleOfflineSubmit} className={styles.formGrid}>
          <div className={styles.formRow}>
            <div className={styles.labelGroup}>
              <label>Months to Credit</label>
              <select
                className="field"
                value={offlineForm.monthsCount}
                onChange={(e) => setOfflineForm((f) => ({ ...f, monthsCount: Number(e.target.value) }))}
              >
                {Array.from({ length: Math.max(1, um.unpaidMonths) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n} Month{n > 1 ? "s" : ""} — {formatPaise(n * monthlyFee)}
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
              <label>Received Date</label>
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
                Reference {offlineForm.paymentMethod === "BANK_TRANSFER" ? "(Required)" : "(Optional)"}
              </label>
              <input
                className="field"
                value={offlineForm.transactionReference}
                onChange={(e) => setOfflineForm((f) => ({ ...f, transactionReference: e.target.value }))}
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
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={savingOffline}>
            {savingOffline ? "Recording..." : "Record & Allocate Installments"}
          </button>
        </form>
      </Modal>

      {/* Block Modal */}
      <Modal
        isOpen={blockOpen}
        onClose={() => !savingBlock && setBlockOpen(false)}
        title="Block User Membership"
      >
        <form onSubmit={handleBlock} className={styles.formGrid}>
          <div className={styles.labelGroup}>
            <label>Block Reason</label>
            <textarea
              className="field"
              rows={3}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-danger" disabled={savingBlock}>
            {savingBlock ? "Blocking..." : "Confirm Block"}
          </button>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal
        isOpen={Boolean(refundTarget)}
        onClose={() => !savingRefund && setRefundTarget(null)}
        title={`Initiate Membership Refund — ${refundTarget?.payment?.paymentReference || ""}`}
      >
        {refundTarget && (
          <form onSubmit={handleRefundSubmit} className={styles.formGrid}>
            <div className={styles.previewSummary}>
              Refunding reverses whole calendar-month installments back to UNPAID/OVERDUE. Max
              refundable months for this payment: <strong>{refundTarget.maxMonths}</strong>
            </div>
            <div className={styles.formRow}>
              <div className={styles.labelGroup}>
                <label>Months to Refund</label>
                <select
                  className="field"
                  value={refundForm.refundMonths}
                  onChange={(e) => setRefundForm((f) => ({ ...f, refundMonths: Number(e.target.value) }))}
                >
                  {Array.from({ length: refundTarget.maxMonths }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} Month{n > 1 ? "s" : ""} — {formatPaise(n * monthlyFee)}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.labelGroup}>
                <label>Refund Method</label>
                {refundTarget.payment.paymentProvider === "RAZORPAY" ? (
                  <input className="field" value="RAZORPAY" disabled />
                ) : (
                  <select
                    className="field"
                    value={refundForm.refundMethod}
                    onChange={(e) => setRefundForm((f) => ({ ...f, refundMethod: e.target.value }))}
                  >
                    <option value="CASH">CASH</option>
                    <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                )}
              </div>
            </div>
            {refundTarget.payment.paymentProvider !== "RAZORPAY" && (
              <div className={styles.labelGroup}>
                <label>Offline Refund Reference Details</label>
                <input
                  className="field"
                  value={refundForm.referenceDetails}
                  onChange={(e) => setRefundForm((f) => ({ ...f, referenceDetails: e.target.value }))}
                  placeholder="Voucher # or bank UTR"
                  required
                />
              </div>
            )}
            <div className={styles.labelGroup}>
              <label>Refund Reason</label>
              <textarea
                className="field"
                rows={2}
                value={refundForm.reason}
                onChange={(e) => setRefundForm((f) => ({ ...f, reason: e.target.value }))}
                required
              />
            </div>
            <button type="submit" className="btn btn-danger" disabled={savingRefund}>
              {savingRefund
                ? "Processing Refund..."
                : `Confirm Refund (${formatPaise(Number(refundForm.refundMonths) * monthlyFee)})`}
            </button>
          </form>
        )}
      </Modal>

      <PaymentReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};

export default AdminMembershipDetail;
