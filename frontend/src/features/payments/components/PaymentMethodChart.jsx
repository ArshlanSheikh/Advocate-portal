import { formatPaise } from "../../../utils/formatters.js";
import styles from "../styles/PaymentDashboard.module.css";

const METHOD_LABELS = {
  ONLINE: "Online (Razorpay)",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

const PaymentMethodChart = ({ items = [] }) => {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Payment Method Distribution</h3>
      </div>

      <div className={styles.barList}>
        {items.map((row) => (
          <div key={row.method} className={styles.barRow}>
            <div className={styles.barMeta}>
              <span>
                <strong>{METHOD_LABELS[row.method] || row.method}</strong>{" "}
                <span style={{ color: "var(--muted)", fontSize: 12 }}>({row.count})</span>
              </span>
              <span>
                <strong>{formatPaise(row.grossAmount)}</strong>{" "}
                <span style={{ color: "var(--muted)", fontSize: 12 }}>({row.percentage}%)</span>
              </span>
            </div>
            <div className={styles.barTrack}>
              <div className={styles.barFill} style={{ width: `${row.percentage}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PaymentMethodChart;
