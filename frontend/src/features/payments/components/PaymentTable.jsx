import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { formatDate, formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import styles from "../styles/PaymentDashboard.module.css";

const PaymentTable = ({ payments = [], pagination = {}, onPageChange }) => {
  const { page = 1, totalRecords = 0, totalPages = 1 } = pagination;

  if (payments.length === 0) {
    return (
      <EmptyState
        title="No matching transactions found"
        message="Try adjusting your timeline, search terms, or filter dropdowns."
      />
    );
  }

  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.ledgerTable}>
          <thead>
            <tr>
              <th>Transaction ID</th>
              <th>User</th>
              <th>Service</th>
              <th>Payment Method</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Payment Date</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p._id}>
                <td>
                  <strong>{p.paymentReference}</strong>
                  {p.receiptNumber && (
                    <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{p.receiptNumber}</div>
                  )}
                </td>
                <td>
                  {p.user ? (
                    <>
                      <strong>{p.user.fullName}</strong>
                      <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                        {p.user.email} &bull; {p.user.role}
                      </div>
                    </>
                  ) : (
                    <span style={{ color: "var(--muted)" }}>{String(p.userId || "—")}</span>
                  )}
                </td>
                <td>{p.serviceType}</td>
                <td>{p.paymentMethod}</td>
                <td>
                  <strong>{formatPaise(p.amount, p.currency)}</strong>
                  {p.refundedAmount > 0 && (
                    <div style={{ fontSize: 11.5, color: "#991b1b" }}>
                      Refunded: {formatPaise(p.refundedAmount, p.currency)}
                    </div>
                  )}
                </td>
                <td>
                  <span className={`status-pill status-pill--${getStatusVariant(p.paymentStatus)}`}>
                    {p.paymentStatus}
                  </span>
                </td>
                <td>{formatDate(p.effectiveDate || p.receivedAt || p.createdAt)}</td>
                <td>
                  <Link
                    to={PATHS.ADMIN_PAYMENT_DETAIL.replace(":id", p._id)}
                    className="btn btn-sm btn-outline"
                  >
                    View Details
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.paginationBar}>
        <span>
          Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalRecords}{" "}
          total records)
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </>
  );
};

export default PaymentTable;
