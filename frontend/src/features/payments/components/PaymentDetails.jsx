import { Link, useParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useFetch } from "../../../hooks/useFetch.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { formatDate, formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import { paymentAdminService } from "../services/paymentAdminService.js";
import styles from "../styles/PaymentDashboard.module.css";

const formatTimestamp = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const KvRow = ({ label, value }) => (
  <div className={styles.kvRow}>
    <span className={styles.kvKey}>{label}</span>
    <span className={styles.kvVal}>{value || "—"}</span>
  </div>
);

const PaymentDetails = () => {
  const { id } = useParams();
  const { data, loading, error } = useFetch(
    (signal) => paymentAdminService.getPaymentDetails(id, signal),
    [id]
  );

  if (loading) return <Loader label="Loading complete payment record..." />;
  if (error) {
    return (
      <div className={styles.pageWrap}>
        <EmptyState title="Unable to load payment details" message={error} />
        <div>
          <Link to={PATHS.ADMIN_PAYMENTS} className="btn btn-sm btn-outline">
            &larr; Back to Payments Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const p = data?.payment || {};
  const user = data?.user || null;
  const onlineInfo = data?.onlineInfo || null;
  const offlineInfo = data?.offlineInfo || null;
  const serviceInfo = data?.serviceInfo || {};
  const refunds = data?.refunds || [];
  const lifecycleEvents = data?.lifecycleEvents || [];

  return (
    <div className={styles.pageWrap}>
      <div className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>READ-ONLY TRANSACTION RECORD</span>
          <h1>{p.paymentReference || "Payment Details"}</h1>
          <p>
            Internal Payment ID: <code>{p._id}</code> &bull; Status:{" "}
            <span className={`status-pill status-pill--${getStatusVariant(p.paymentStatus)}`}>
              {p.paymentStatus}
            </span>
          </p>
        </div>

        <div className={styles.headerActions}>
          <Link to={PATHS.ADMIN_PAYMENTS} className="btn btn-sm btn-outline">
            &larr; Back to Payments
          </Link>
        </div>
      </div>

      <div className={styles.detailGrid}>
        {/* A. Basic Information */}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Basic Payment Information</h2>
          </div>
          <div className={styles.kvList}>
            <KvRow label="Payment ID" value={p._id} />
            <KvRow label="Transaction ID" value={p.paymentReference} />
            <KvRow label="Amount" value={formatPaise(p.amount, p.currency)} />
            <KvRow label="Refunded Amount" value={formatPaise(p.refundedAmount, p.currency)} />
            <KvRow label="Net Retained" value={formatPaise(p.netAmount, p.currency)} />
            <KvRow label="Currency" value={p.currency} />
            <KvRow label="Payment Status" value={p.paymentStatus} />
            <KvRow label="Payment Method" value={p.paymentMethod} />
            <KvRow label="Service Type" value={p.serviceType} />
            <KvRow label="Created Date" value={formatTimestamp(p.createdAt)} />
            <KvRow label="Received Date" value={formatTimestamp(p.receivedAt)} />
            <KvRow label="Last Updated" value={formatTimestamp(p.updatedAt)} />
            {p.remarks && <KvRow label="Remarks" value={p.remarks} />}
          </div>
        </section>

        {/* B. User Information */}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>User Information</h2>
          </div>
          {user ? (
            <div className={styles.kvList}>
              <KvRow label="Full Name" value={user.fullName} />
              <KvRow label="User ID" value={user._id} />
              <KvRow label="Email" value={user.email} />
              <KvRow label="Mobile" value={user.mobile} />
              <KvRow label="Designation / Role" value={user.designation || user.role} />
              <KvRow label="Account Status" value={user.accountStatus} />
              {user.barCouncilNumber && (
                <KvRow label="Bar Council No." value={user.barCouncilNumber} />
              )}
            </div>
          ) : (
            <EmptyState
              title="Associated user not found"
              message="No matching user profile record exists for this userId."
            />
          )}
        </section>

        {/* C / D. Online or Offline Method Information */}
        {onlineInfo ? (
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Online Gateway Information</h2>
            </div>
            <div className={styles.kvList}>
              <KvRow label="Payment Provider" value={onlineInfo.paymentProvider} />
              <KvRow label="Provider Order ID" value={onlineInfo.providerOrderId} />
              <KvRow label="Provider Payment ID" value={onlineInfo.providerPaymentId} />
              <KvRow label="Gateway Reference" value={onlineInfo.transactionReference} />
              <KvRow label="Receipt Number" value={onlineInfo.receiptNumber} />
              <KvRow label="Callback Sync Status" value={onlineInfo.callbackStatus} />
              {onlineInfo.callbackError && (
                <KvRow label="Callback Error" value={onlineInfo.callbackError} />
              )}
              <KvRow
                label="Webhooks Recorded"
                value={
                  onlineInfo.webhookEvents?.length > 0
                    ? onlineInfo.webhookEvents.join(", ")
                    : "None"
                }
              />
              <KvRow label="Initiated At" value={formatTimestamp(onlineInfo.createdAt)} />
              <KvRow label="Verified / Captured At" value={formatTimestamp(onlineInfo.receivedAt)} />
              {onlineInfo.expiresAt && (
                <KvRow label="Order Expiry" value={formatTimestamp(onlineInfo.expiresAt)} />
              )}
            </div>
          </section>
        ) : (
          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2 className={styles.panelTitle}>Offline Payment Information</h2>
            </div>
            {offlineInfo ? (
              <div className={styles.kvList}>
                <KvRow label="Offline Method" value={offlineInfo.paymentMethod} />
                <KvRow label="Receipt Number" value={offlineInfo.receiptNumber} />
                <KvRow label="Transaction / Bank / Ref No." value={offlineInfo.transactionReference} />
                <KvRow
                  label="Recorded By"
                  value={
                    offlineInfo.recordedBy
                      ? `${offlineInfo.recordedBy.fullName} (${offlineInfo.recordedBy.role})`
                      : "System / Admin"
                  }
                />
                <KvRow label="Payment Received Date" value={formatDate(offlineInfo.receivedAt)} />
                {offlineInfo.remarks && <KvRow label="Remarks / Notes" value={offlineInfo.remarks} />}
                {offlineInfo.metadata?.bankName && (
                  <KvRow label="Bank Name" value={offlineInfo.metadata.bankName} />
                )}
                {offlineInfo.metadata?.chequeNumber && (
                  <KvRow label="Cheque Number" value={offlineInfo.metadata.chequeNumber} />
                )}
                {offlineInfo.metadata?.chequeDate && (
                  <KvRow label="Cheque Date" value={formatDate(offlineInfo.metadata.chequeDate)} />
                )}
              </div>
            ) : (
              <EmptyState title="No offline metadata" message="No additional offline fields recorded." />
            )}
          </section>
        )}

        {/* E. Service Information */}
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Linked Service Details</h2>
          </div>
          <div className={styles.kvList}>
            <KvRow label="Service Type" value={serviceInfo.serviceType} />
            <KvRow label="Service Reference ID" value={serviceInfo.serviceReferenceId} />

            {serviceInfo.membership && (
              <>
                <KvRow label="Membership Plan" value={serviceInfo.membership.planName} />
                <KvRow label="Enrollment Status" value={serviceInfo.membership.status} />
                <KvRow
                  label="Installment Progress"
                  value={`${serviceInfo.membership.paidMonths}/${serviceInfo.membership.totalMonths} months`}
                />
                <KvRow
                  label="Allocated Months"
                  value={
                    serviceInfo.allocatedInstallments?.length > 0
                      ? serviceInfo.allocatedInstallments
                          .map((i) => `${SHORT_MONTHS[(i.month - 1) % 12]} ${i.year}`)
                          .join(", ")
                      : serviceInfo.metadata?.targetMonths?.join(", ") || "Pending / None linked"
                  }
                />
                <div style={{ marginTop: 6 }}>
                  <Link
                    to={PATHS.ADMIN_MEMBERSHIP_USER_DETAIL.replace(
                      ":id",
                      serviceInfo.membership.userMembershipId
                    )}
                    className="btn btn-sm btn-outline"
                  >
                    Open Membership Record &rarr;
                  </Link>
                </div>
              </>
            )}

            {!serviceInfo.membership && serviceInfo.serviceType !== "MEMBERSHIP" && (
              <KvRow
                label="Service Module Data"
                value={
                  Object.keys(serviceInfo.metadata || {}).length > 0
                    ? JSON.stringify(serviceInfo.metadata)
                    : "Standalone service reference only"
                }
              />
            )}
          </div>
        </section>
      </div>

      {/* Refund History if present */}
      {refunds.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>Refund Records ({refunds.length})</h2>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.ledgerTable}>
              <thead>
                <tr>
                  <th>Refund Ref</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th>Reason</th>
                  <th>Processed By</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((rf) => (
                  <tr key={rf._id}>
                    <td><strong>{rf.refundReference}</strong></td>
                    <td>{formatPaise(rf.refundAmount, rf.currency)}</td>
                    <td>{rf.refundMethod}</td>
                    <td>
                      <span className={`status-pill status-pill--${getStatusVariant(rf.refundStatus)}`}>
                        {rf.refundStatus}
                      </span>
                    </td>
                    <td>{rf.reason}</td>
                    <td>{rf.processedBy ? `${rf.processedBy.fullName} (${rf.processedBy.role})` : "—"}</td>
                    <td>{formatTimestamp(rf.processedAt || rf.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* F. Payment Lifecycle / Audit Timeline */}
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Payment Lifecycle &amp; Audit Events</h2>
        </div>
        {lifecycleEvents.length === 0 ? (
          <EmptyState title="No lifecycle events available" message="No stored events found." />
        ) : (
          <div className={styles.timelineFeed}>
            {lifecycleEvents.map((ev, idx) => (
              <div key={`${ev.event}-${idx}`} className={styles.timelineEvent}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong style={{ color: "var(--navy)", fontSize: 13 }}>{ev.label}</strong>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {formatTimestamp(ev.timestamp)}
                  </span>
                </div>
                {ev.details && (
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{ev.details}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default PaymentDetails;
