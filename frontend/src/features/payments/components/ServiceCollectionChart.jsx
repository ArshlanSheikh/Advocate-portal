import { formatPaise } from "../../../utils/formatters.js";
import styles from "../styles/PaymentDashboard.module.css";

const SERVICE_LABELS = {
  MEMBERSHIP: "Membership",
  DONATION: "Donation",
  VAKALATNAMA: "Vakalatnama",
  OTHER: "Other Services",
};

const ServiceCollectionChart = ({ items = [] }) => {
  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>Service-Wise Collection</h3>
      </div>

      <div className={styles.barList}>
        {items.map((row) => (
          <div key={row.serviceType} className={styles.barRow}>
            <div className={styles.barMeta}>
              <span>
                <strong>{SERVICE_LABELS[row.serviceType] || row.serviceType}</strong>{" "}
                <span style={{ color: "var(--muted)", fontSize: 12 }}>({row.count})</span>
              </span>
              <span>
                <strong>{formatPaise(row.grossAmount)}</strong>{" "}
                <span style={{ color: "var(--muted)", fontSize: 12 }}>({row.percentage}%)</span>
              </span>
            </div>
            <div className={styles.barTrack}>
              <div
                className={`${styles.barFill} ${styles.barFillGold}`}
                style={{ width: `${row.percentage}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ServiceCollectionChart;
