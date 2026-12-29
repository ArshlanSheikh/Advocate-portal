import { formatPaise } from "../../../utils/formatters.js";
import styles from "../styles/PaymentDashboard.module.css";

const PaymentSummary = ({ overview }) => {
  const stats = overview || {};

  const cards = [
    {
      label: "Gross Collection",
      value: formatPaise(stats.grossCollection),
      sub: `${stats.totalTransactions ?? 0} successful transactions`,
      tone: "highlight",
    },
    {
      label: "Total Transactions",
      value: String(stats.totalTransactions ?? 0),
      sub: `${stats.totalRecords ?? 0} total records in range`,
    },
    {
      label: "Online Collection",
      value: formatPaise(stats.onlineCollection),
      sub: `${stats.onlineTransactions ?? 0} online payments`,
    },
    {
      label: "Offline Collection",
      value: formatPaise(stats.offlineCollection),
      sub: `${stats.offlineTransactions ?? 0} cash / bank / other`,
    },
    {
      label: "Pending Payments",
      value: `${stats.pendingCount ?? 0} (${formatPaise(stats.pendingAmount)})`,
      sub: "Excluded from collected revenue",
      tone: "warn",
    },
    {
      label: "Failed Payments",
      value: String(stats.failedCount ?? 0),
      sub: formatPaise(stats.failedAmount),
      tone: "danger",
    },
    {
      label: "Cancelled Payments",
      value: String(stats.cancelledCount ?? 0),
      sub: formatPaise(stats.cancelledAmount),
    },
    {
      label: "Total Refunds",
      value: formatPaise(stats.totalRefunds),
      sub: `${stats.refundedTransactionsCount ?? 0} refunded transactions`,
      tone: "danger",
    },
    {
      label: "Net Collection",
      value: formatPaise(stats.netCollection),
      sub: "Gross Collection minus actual refunds",
      tone: "success",
    },
  ];

  return (
    <section className={styles.kpiGrid} aria-label="Payment overview summary cards">
      {cards.map((card) => (
        <div
          key={card.label}
          className={`${styles.kpiCard} ${card.tone === "highlight" ? styles.kpiCardHighlight : ""}`}
        >
          <span className={styles.kpiLabel}>{card.label}</span>
          <strong
            className={`${styles.kpiValue} ${
              card.tone === "success"
                ? styles.kpiValueSuccess
                : card.tone === "warn"
                ? styles.kpiValueWarn
                : card.tone === "danger"
                ? styles.kpiValueDanger
                : ""
            }`}
          >
            {card.value}
          </strong>
          <span className={styles.kpiSub}>{card.sub}</span>
        </div>
      ))}
    </section>
  );
};

export default PaymentSummary;
