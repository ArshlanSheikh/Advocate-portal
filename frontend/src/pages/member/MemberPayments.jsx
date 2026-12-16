import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { memberService } from "../../services/memberService.js";
import { publicService } from "../../services/publicService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import Pagination from "../../components/common/Pagination/Pagination.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatCurrency, formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./MemberPages.module.css";

const MemberPayments = () => {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useFetch(
    (signal) => memberService.getPayments({ page, limit: 10 }, signal),
    [page]
  );
  const { data: catData } = useFetch((signal) => publicService.getMembershipCategories(signal), []);
  const categories = catData?.categories || [];

  const [paymentType, setPaymentType] = useState("renewal");
  const [categoryId, setCategoryId] = useState("");
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [checkoutData, setCheckoutData] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setCreatingOrder(true);
    setBanner({ type: "", text: "" });
    try {
      const res = await memberService.createPaymentOrder({
        paymentType,
        categoryId: categoryId || categories[0]?._id,
      });
      setCheckoutData(res);
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to create payment order." });
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleVerifySandbox = async () => {
    if (!checkoutData?.payment || !checkoutData?.gatewayOrder?.sandboxHelper) return;
    setVerifying(true);
    try {
      await memberService.verifyPayment({
        paymentId: checkoutData.payment._id,
        ...checkoutData.gatewayOrder.sandboxHelper,
      });
      setCheckoutData(null);
      setBanner({ type: "ok", text: "Payment verified cryptographically and receipt issued." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Payment verification failed." });
    } finally {
      setVerifying(false);
    }
  };

  const handleOpenReceipt = async (paymentId) => {
    try {
      const res = await memberService.getReceipt(paymentId);
      setReceipt(res?.receipt || null);
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to load receipt." });
    }
  };

  if (loading) return <Loader label="Loading payments & receipts..." />;
  if (error) return <EmptyState title="Unable to load payments" message={error} />;

  const payments = data?.payments || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Fee Payments &amp; Receipts</h1>
          <p>Fees are calculated authoritatively on the server and verified via HMAC signatures.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel} style={{ marginBottom: 18 }}>
        <h2>Initiate Membership Fee Payment</h2>
        <form className={styles.formGrid} onSubmit={handleCreateOrder}>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Payment Purpose</label>
              <select
                className="field"
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
              >
                <option value="admission">New Admission Fee (+ ₹200 Welfare Cess)</option>
                <option value="renewal">Annual Renewal Fee (+ ₹200 Welfare Cess)</option>
                <option value="welfare_cess">Welfare Trust Contribution</option>
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Membership Category</label>
              <select
                className="field"
                value={categoryId || categories[0]?._id || ""}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} (Adm: {formatCurrency(c.admissionFee)} / Ren: {formatCurrency(c.renewalFee)})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={creatingOrder || !categories.length}>
              {creatingOrder ? "Creating Gateway Order..." : "Create Payment Order"}
            </button>
          </div>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>Transaction History</h2>
        {payments.length === 0 ? (
          <EmptyState title="No transactions yet" message="Initiate a fee payment above to see receipts here." />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Order Ref</th>
                  <th>Category / Type</th>
                  <th>Amount</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td><code>{p.gatewayOrderId || p.receiptNumber || p._id}</code></td>
                    <td>{p.categoryId?.name || "Membership"} ({p.paymentType})</td>
                    <td><strong>{formatCurrency(p.amount)}</strong></td>
                    <td>{formatDate(p.paidAt || p.createdAt)}</td>
                    <td>
                      <span className={`status-pill status-pill--${getStatusVariant(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      {p.status === "verified" || p.status === "paid" ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => handleOpenReceipt(p._id)}
                        >
                          View Receipt
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data?.page || 1} totalPages={data?.totalPages || 1} onPageChange={setPage} />
      </section>

      <Modal
        isOpen={Boolean(checkoutData)}
        onClose={() => setCheckoutData(null)}
        title="Sandbox Payment Gateway Confirmation"
      >
        {checkoutData && (
          <div style={{ display: "grid", gap: 12 }}>
            <p style={{ margin: 0 }}>
              Order Created: <strong>{checkoutData.gatewayOrder?.orderId}</strong>
            </p>
            <p style={{ margin: 0 }}>
              Payable Total (computed by server):{" "}
              <strong>{formatCurrency(checkoutData.payment?.amount)}</strong>
            </p>
            {checkoutData.gatewayOrder?.sandboxHelper ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={verifying}
                onClick={handleVerifySandbox}
              >
                {verifying ? "Verifying HMAC Signature..." : "Complete & Verify Sandbox Payment"}
              </button>
            ) : (
              <p>Complete payment through configured gateway modal to verify.</p>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={`Official Receipt ${receipt?.receiptNumber || ""}`}
      >
        {receipt && (
          <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
            <div><strong>Advocate:</strong> {receipt.userId?.fullName} ({receipt.userId?.email})</div>
            <div><strong>Receipt No.:</strong> {receipt.receiptNumber || "N/A"}</div>
            <div><strong>Category:</strong> {receipt.categoryId?.name} ({receipt.paymentType})</div>
            <div><strong>Amount Paid:</strong> {formatCurrency(receipt.amount)}</div>
            <div><strong>Gateway Payment ID:</strong> <code>{receipt.gatewayPaymentId || "Manual"}</code></div>
            <div><strong>Paid On:</strong> {formatDate(receipt.paidAt || receipt.updatedAt)}</div>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => window.print()}>
              Print Receipt
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default MemberPayments;
