import { formatPaise, getStatusVariant } from "../../../utils/formatters.js";
import PaymentTrendChart from "./PaymentTrendChart.jsx";
import PaymentMethodChart from "./PaymentMethodChart.jsx";
import ServiceCollectionChart from "./ServiceCollectionChart.jsx";
import styles from "../styles/PaymentDashboard.module.css";

const PaymentAnalytics = ({ analytics }) => {
  const data = analytics || {};
  const byStatus = data.byStatus || [];

  return (
    <section className={styles.analyticsGrid} aria-label="Payment analytics">
      <PaymentTrendChart trend={data.trend || []} granularity={data.granularity || "monthly"} />

      <PaymentMethodChart items={data.byMethod || []} />

      <ServiceCollectionChart items={data.byService || []} />

      <div className={`${styles.panel} ${styles.analyticsWide}`}>
        <div className={styles.panelHeader}>
          <h3 className={styles.panelTitle}>Payment Status Distribution</h3>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>
            Refunded amounts are tracked separately and never counted as new collections
          </span>
        </div>

        <div className={styles.statusGrid}>
          {byStatus.map((row) => (
            <div key={row.status} className={styles.statusCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className={`status-pill status-pill--${getStatusVariant(row.status)}`}>
                  {row.status}
                </span>
                <strong style={{ fontSize: 14, color: "var(--navy)" }}>{row.count}</strong>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: "var(--navy)", marginTop: 4 }}>
                {formatPaise(row.amount)}
              </div>
              {row.refundedAmount > 0 && (
                <div style={{ fontSize: 11.5, color: "#991b1b" }}>
                  Refunded: {formatPaise(row.refundedAmount)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PaymentAnalytics;
