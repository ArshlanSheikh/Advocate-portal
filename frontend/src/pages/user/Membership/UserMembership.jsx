import { useEffect, useState } from "react";
import { useAuth } from "../../../hooks/useAuth.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { userService } from "../../../services/userService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Modal from "../../../components/common/Modal/Modal.jsx";
import PaymentReceiptModal from "../../../components/common/PaymentReceiptModal/PaymentReceiptModal.jsx";
import { formatDate, formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import { launchRazorpayCheckout } from "../../../utils/razorpayCheckout.js";
import styles from "./UserMembership.module.css";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const UserMembership = () => {
  const { user } = useAuth();
  const { data: listData, loading: listLoading, error: listError, refetch: refetchList } = useFetch(
    (signal) => userService.getMemberships(signal),
    []
  );
  const memberships = listData?.memberships || [];

  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    if (memberships.length > 0 && (!selectedId || !memberships.some((m) => m._id === selectedId))) {
      setSelectedId(memberships[0]._id);
    }
  }, [memberships, selectedId]);

  const {
    data: detailData,
    loading: detailLoading,
    refetch: refetchDetail,
  } = useFetch(
    (signal) =>
      selectedId ? userService.getMembershipDetail(selectedId, signal) : Promise.resolve(null),
    [selectedId]
  );

  const [monthsCount, setMonthsCount] = useState(1);
  const [initiating, setInitiating] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sandboxCheckout, setSandboxCheckout] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const activeUm = detailData?.userMembership || null;
  const installments = detailData?.installments || [];
  const payments = detailData?.payments || [];
  const snap = activeUm?.membershipSnapshot || {};

  useEffect(() => {
    if (activeUm && activeUm.unpaidMonths > 0) {
      setMonthsCount((prev) => Math.min(Math.max(1, prev), activeUm.unpaidMonths));
    }
  }, [activeUm?._id, activeUm?.unpaidMonths]);

  const nowMs = Date.now();
  const pendingPayments = payments.filter(
    (p) =>
      p.paymentStatus === "PENDING" &&
      (!p.expiresAt || new Date(p.expiresAt).getTime() > nowMs)
  );

  const refreshMembershipData = () => {
    refetchList();
    refetchDetail();
  };

  const completeVerification = async ({ paymentId, payload }) => {
    setVerifying(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await userService.verifyOnlinePayment({ paymentId, ...payload });
      setSandboxCheckout(null);
      setBanner({
        type: "ok",
        text: res.callbackDelivered === false
          ? "Payment verified! Allocation sync is pending and will be finalized shortly."
          : "Payment verified successfully! Your monthly installments and receipt have been updated.",
      });
      refreshMembershipData();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Payment verification failed." });
    } finally {
      setVerifying(false);
    }
  };

  const handlePayNow = async () => {
    if (!activeUm) return;
    setInitiating(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await userService.initiateMembershipOrder(activeUm._id, {
        monthsCount: Number(monthsCount),
      });
      const { payment, order } = res;

      launchRazorpayCheckout({
        order,
        user,
        description: `${snap.name} (${monthsCount} month installment)`,
        onVerify: (payload) => completeVerification({ paymentId: payment._id, payload }),
        onCancel: () => {
          setBanner({ type: "err", text: "Razorpay checkout was cancelled before payment completion." });
          refreshMembershipData();
        },
        onSandboxFallback: (ord) => {
          setSandboxCheckout({ payment, order: ord, monthsCount });
        },
      });
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to initiate payment order." });
    } finally {
      setInitiating(false);
    }
  };

  const handleResumePending = async (pendingPayment) => {
    if (!pendingPayment?._id) return;
    setResuming(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await userService.resumePendingPayment(pendingPayment._id);
      if (res.alreadyCompleted) {
        setBanner({
          type: "ok",
          text: "Your payment was already captured at Razorpay and your installments have been updated.",
        });
        refreshMembershipData();
        return;
      }

      const resumedMonths = res.payment?.metadata?.monthsCount || monthsCount;
      launchRazorpayCheckout({
        order: res.order,
        user,
        description: `${snap.name} (${resumedMonths} month installment)`,
        onVerify: (payload) => completeVerification({ paymentId: res.payment._id, payload }),
        onCancel: () => {
          setBanner({
            type: "err",
            text: "Checkout closed before payment completion. You can Resume or Cancel the pending order below.",
          });
          refreshMembershipData();
        },
        onSandboxFallback: (ord) => {
          setSandboxCheckout({ payment: res.payment, order: ord, monthsCount: resumedMonths });
        },
      });
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to resume pending payment." });
      refreshMembershipData();
    } finally {
      setResuming(false);
    }
  };

  const handleCancelPending = async (paymentId) => {
    setCancelling(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await userService.cancelPendingPayment(paymentId);
      setBanner({
        type: "ok",
        text: res.recoveredFromGateway
          ? "Payment was already captured by Razorpay and has been verified automatically."
          : "Pending payment order cancelled. You can initiate a fresh payment.",
      });
      refreshMembershipData();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to cancel pending order." });
      refreshMembershipData();
    } finally {
      setCancelling(false);
    }
  };

  const handleViewReceipt = async (paymentId) => {
    try {
      const res = await userService.getPaymentById(paymentId);
      setReceipt(res.payment);
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to load receipt." });
    }
  };

  if (listLoading) return <Loader label="Loading your memberships..." />;
  if (listError) return <EmptyState title="Unable to load memberships" message={listError} />;

  const previewSteps = activeUm
    ? Array.from({ length: Math.min(4, activeUm.unpaidMonths || 0) }, (_, i) => i + 1)
    : [];

  return (
    <div>
      <div className={styles.header}>
        <div>
          <h1>My Membership &amp; Monthly Installments</h1>
          <p>
            View enrolled Bar Association memberships, monthly payment slots, and pay earliest unpaid
            installments online via Razorpay.
          </p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {memberships.length === 0 ? (
        <section className={styles.panel}>
          <EmptyState
            title="No memberships enrolled yet"
            message="Eligible Bar Association memberships are assigned automatically once administration activates a plan for your role."
          />
        </section>
      ) : (
        <>
          {memberships.length > 1 && (
            <div className={styles.tabs}>
              {memberships.map((m) => (
                <button
                  key={m._id}
                  type="button"
                  className={`btn btn-sm ${selectedId === m._id ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setSelectedId(m._id)}
                >
                  {m.membershipSnapshot?.name} ({m.paidMonths}/{m.totalMonths})
                </button>
              ))}
            </div>
          )}

          {detailLoading || !activeUm ? (
            <Loader label="Loading membership installments..." />
          ) : (
            <>
              <section className={styles.panel}>
                <div className={styles.panelHeader}>
                  <div>
                    <h2>{snap.name}</h2>
                    <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>
                      Validity: <strong>{formatDate(snap.startDate)}</strong> &ndash;{" "}
                      <strong>{formatDate(snap.endDate)}</strong> &bull; Deadline:{" "}
                      <strong>{formatDate(snap.paymentDeadline)}</strong>
                    </div>
                  </div>
                  <span className={`status-pill status-pill--${getStatusVariant(activeUm.status)}`}>
                    {activeUm.status}
                  </span>
                </div>

                {activeUm.isBlocked && (
                  <div className={styles.bannerErr}>
                    <strong>Membership Blocked:</strong>{" "}
                    {activeUm.blockReason || "Online payments are temporarily disabled by administration."}
                  </div>
                )}

                <div className={styles.kpiGrid}>
                  <div className={styles.kpiCard}>
                    <span>Monthly Fee</span>
                    <strong>{formatPaise(snap.monthlyFee)}</strong>
                  </div>
                  <div className={styles.kpiCard}>
                    <span>Total Payable</span>
                    <strong>{formatPaise(snap.totalAmount)}</strong>
                  </div>
                  <div className={styles.kpiCard}>
                    <span>Total Paid</span>
                    <strong>{formatPaise(activeUm.totalPaid)}</strong>
                  </div>
                  <div className={styles.kpiCard}>
                    <span>Remaining Amount</span>
                    <strong>{formatPaise(activeUm.remainingAmount)}</strong>
                  </div>
                </div>

                <h3 style={{ margin: "6px 0 4px", fontSize: 16 }}>
                  Monthly Installments ({activeUm.paidMonths}/{activeUm.totalMonths} paid)
                </h3>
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

                {!activeUm.isBlocked && activeUm.unpaidMonths > 0 && (
                  <div className={styles.payBox}>
                    <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>
                      Pay Monthly Installments (Allocated Automatically to Earliest Unpaid Months)
                    </h3>

                    {pendingPayments.length > 0 && (
                      <div className={styles.bannerWarn}>
                        <div>
                          You have a pending online payment ({pendingPayments[0].paymentReference}) for{" "}
                          <strong>{formatPaise(pendingPayments[0].amount)}</strong>. Complete it or cancel
                          before starting a new order.
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={resuming || cancelling}
                            onClick={() => handleResumePending(pendingPayments[0])}
                          >
                            {resuming ? "Opening Checkout..." : "Resume Payment"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            disabled={resuming || cancelling}
                            onClick={() => handleCancelPending(pendingPayments[0]._id)}
                          >
                            {cancelling ? "Cancelling..." : "Cancel Pending Order"}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className={styles.payGrid}>
                      <div>
                        <label
                          htmlFor="um-months-select"
                          style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 6 }}
                        >
                          Select Number of Months
                        </label>
                        <select
                          id="um-months-select"
                          className="field"
                          value={monthsCount}
                          onChange={(e) => setMonthsCount(Number(e.target.value))}
                        >
                          {Array.from({ length: activeUm.unpaidMonths }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n}>
                              {n} Month{n > 1 ? "s" : ""} — {formatPaise(n * (snap.monthlyFee || 0))}
                            </option>
                          ))}
                        </select>
                        <div style={{ marginTop: 12 }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={initiating || pendingPayments.length > 0}
                            onClick={handlePayNow}
                          >
                            {initiating
                              ? "Creating Order..."
                              : `Pay ${formatPaise(monthsCount * (snap.monthlyFee || 0))} Now`}
                          </button>
                        </div>
                      </div>

                      {previewSteps.length > 0 && (
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                            Installment Calculation Preview
                          </div>
                          <table className={styles.previewTable}>
                            <thead>
                              <tr>
                                <th>Months</th>
                                <th>Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {previewSteps.map((step) => (
                                <tr
                                  key={step}
                                  className={monthsCount === step ? styles.previewRowActive : ""}
                                >
                                  <td>{step} Month{step > 1 ? "s" : ""}</td>
                                  <td>{formatPaise(step * (snap.monthlyFee || 0))}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>

              <section className={styles.panel}>
                <div className={styles.panelHeader}>
                  <h2>Payment History</h2>
                </div>
                {payments.length === 0 ? (
                  <EmptyState
                    title="No membership payments recorded"
                    message="Completed online and counter/bank payments appear here with receipts."
                  />
                ) : (
                  <div className={styles.tableWrap}>
                    <table className={styles.historyTable}>
                      <thead>
                        <tr>
                          <th>Payment Reference</th>
                          <th>Amount</th>
                          <th>Date</th>
                          <th>Method</th>
                          <th>Status</th>
                          <th>Receipt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payments.map((p) => (
                          <tr key={p._id}>
                            <td>
                              <strong>{p.paymentReference}</strong>
                              {p.receiptNumber && (
                                <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                                  {p.receiptNumber}
                                </div>
                              )}
                            </td>
                            <td>
                              <strong>{formatPaise(p.amount, p.currency)}</strong>
                              {p.refundedAmount > 0 && (
                                <div style={{ fontSize: 11.5, color: "var(--red)" }}>
                                  Refunded: {formatPaise(p.refundedAmount)}
                                </div>
                              )}
                            </td>
                            <td>{formatDate(p.receivedAt || p.createdAt)}</td>
                            <td>{p.paymentMethod}</td>
                            <td>
                              <span className={`status-pill status-pill--${getStatusVariant(p.paymentStatus)}`}>
                                {p.paymentStatus}
                              </span>
                            </td>
                            <td>
                              {["SUCCESS", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.paymentStatus) ? (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline"
                                  onClick={() => handleViewReceipt(p._id)}
                                >
                                  Download Receipt
                                </button>
                              ) : (
                                <span style={{ fontSize: 12, color: "var(--muted)" }}>—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      <Modal
        isOpen={Boolean(sandboxCheckout)}
        onClose={() => !verifying && setSandboxCheckout(null)}
        title="Razorpay Sandbox Checkout"
      >
        {sandboxCheckout && (
          <div className={styles.modalGrid}>
            <p style={{ margin: 0 }}>
              Confirm membership payment of{" "}
              <strong>{formatPaise(sandboxCheckout.payment?.amount)}</strong> for{" "}
              <strong>{sandboxCheckout.monthsCount} month(s)</strong> ({snap.name}).
            </p>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
              Order ID: <code>{sandboxCheckout.order?.providerOrderId}</code>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={verifying}
              onClick={() =>
                completeVerification({
                  paymentId: sandboxCheckout.payment._id,
                  payload: {
                    providerOrderId: sandboxCheckout.order.sandboxHelper.providerOrderId,
                    providerPaymentId: sandboxCheckout.order.sandboxHelper.providerPaymentId,
                    providerSignature: sandboxCheckout.order.sandboxHelper.providerSignature,
                  },
                })
              }
            >
              {verifying ? "Verifying & Allocating Months..." : "Complete & Verify Payment"}
            </button>
          </div>
        )}
      </Modal>

      <PaymentReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
};

export default UserMembership;
