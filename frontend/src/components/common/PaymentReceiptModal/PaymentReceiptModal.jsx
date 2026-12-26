import Modal from "../Modal/Modal.jsx";
import { formatDate, formatPaise } from "../../../utils/formatters.js";

const PaymentReceiptModal = ({ receipt, onClose }) => (
  <Modal isOpen={Boolean(receipt)} onClose={onClose} title="Official Payment Receipt">
    {receipt && (
      <div style={{ lineHeight: 1.7 }}>
        <div style={{ borderBottom: "2px solid var(--navy)", paddingBottom: 10, marginBottom: 12 }}>
          <strong style={{ fontFamily: "var(--font-serif)", fontSize: 18, color: "var(--navy)" }}>
            District Bar Association — Official Fee Receipt
          </strong>
          <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
            Receipt No: <strong>{receipt.receiptNumber || "—"}</strong> &bull; Ref:{" "}
            <strong>{receipt.paymentReference}</strong>
          </div>
        </div>
        <div><strong>Payer:</strong> {receipt.userId?.fullName || "—"} ({receipt.userId?.email || "—"})</div>
        <div><strong>Service:</strong> {receipt.metadata?.membershipName || receipt.serviceType}</div>
        <div>
          <strong>Installment Months:</strong>{" "}
          {receipt.metadata?.targetMonths?.length
            ? receipt.metadata.targetMonths.join(", ")
            : `${receipt.metadata?.monthsCount || 1} month(s)`}
        </div>
        <div><strong>Amount Paid:</strong> {formatPaise(receipt.amount, receipt.currency)}</div>
        <div><strong>Payment Method:</strong> {receipt.paymentMethod} ({receipt.paymentProvider})</div>
        <div><strong>Status:</strong> {receipt.paymentStatus}</div>
        <div><strong>Payment Date:</strong> {formatDate(receipt.receivedAt || receipt.createdAt)}</div>
        <div>
          <strong>Reference:</strong>{" "}
          {receipt.providerPaymentId || receipt.transactionReference || receipt.providerOrderId || "—"}
        </div>
        {receipt.recordedBy?.fullName && (
          <div><strong>Recorded By:</strong> {receipt.recordedBy.fullName}</div>
        )}
        {receipt.remarks && <div><strong>Remarks:</strong> {receipt.remarks}</div>}
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
            Print / Save Receipt PDF
          </button>
        </div>
      </div>
    )}
  </Modal>
);

export default PaymentReceiptModal;
