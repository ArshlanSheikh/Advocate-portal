import { useState } from "react";
import { hasPermission } from "../../constants/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { formatCurrency, formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminPayments = () => {
  const { user } = useAuth();
  const canVerify = hasPermission(user, "payment:verify_offline");
  const canRefund = hasPermission(user, "payment:refund");

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [banner, setBanner] = useState({ type: "", text: "" });
  const debouncedSearch = useDebounce(search, 350);

  const { data, loading, error, refetch } = useFetch(
    (signal) =>
      adminService.getAllPayments({ status: statusFilter, search: debouncedSearch, page, limit: 15 }, signal),
    [statusFilter, debouncedSearch, page]
  );

  const handleVerifyOffline = async (paymentId) => {
    const ref = window.prompt("Enter bank / DD / UTR transaction reference:");
    if (!ref) return;
    try {
      await adminService.verifyOfflinePayment(paymentId, { bankReference: ref });
      setBanner({ type: "ok", text: "Offline payment verified and receipt generated." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Verification failed." });
    }
  };

  const handleRefund = async (paymentId) => {
    const reason = window.prompt("Enter refund reason (audited):");
    if (!reason) return;
    try {
      await adminService.refundPayment(paymentId, { reason });
      setBanner({ type: "ok", text: "Payment marked refunded and logged to Audit Trail." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Refund failed." });
    }
  };

  const payments = data?.payments || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Payments &amp; Fee Ledger</h1>
          <p>Monitor verified transactions, approve offline bank/DD settlements, and process audited refunds.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {/* <section className={styles.panel}>
        <div className={styles.toolbar}> */}


<section className={`${styles.panel} ${styles.paymentsPanel}`}>
  <div className={`${styles.toolbar} ${styles.paymentsToolbar}`}>


          {/* <input
            className="field"
            type="search" */}


                <input
            className={`field ${styles.paymentsSearch}`}
            type="search"

            style={{ maxWidth: 320 }}
            placeholder="Search order ID or receipt no..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          {/* <select
            className="field" */}


<select
  className={`field ${styles.paymentsFilter}`}


            style={{ width: 190 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="created">Pending / Created</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={payments}
          page={data?.page || 1}
          totalPages={data?.totalPages || 1}
          onPageChange={setPage}
          columns={[
            {
              key: "member",
              header: "Member",
              render: (p) => (
                <div>
                  <strong>{p.userId?.fullName || "—"}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.userId?.email}</div>
                </div>
              ),
            },
            { key: "type", header: "Category", render: (p) => `${p.categoryId?.name || "Fee"} (${p.paymentType})` },
            { key: "amount", header: "Amount", render: (p) => <strong>{formatCurrency(p.amount)}</strong> },
            { key: "receipt", header: "Receipt / Order", render: (p) => <code>{p.receiptNumber || p.gatewayOrderId}</code> },
            { key: "date", header: "Date", render: (p) => formatDate(p.paidAt || p.createdAt) },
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
                  {canVerify && ["created", "pending"].includes(p.status) && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => handleVerifyOffline(p._id)}
                    >
                      Verify Offline
                    </button>
                  )}
                  {canRefund && p.status === "verified" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleRefund(p._id)}
                    >
                      Refund
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
};

export default AdminPayments;
