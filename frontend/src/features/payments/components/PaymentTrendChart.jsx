import { formatPaise } from "../../../utils/formatters.js";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import styles from "../styles/PaymentDashboard.module.css";

const formatCompactAmount = (paise) => {
  const inr = Number(paise || 0) / 100;
  if (inr >= 100000) return `₹${(inr / 100000).toFixed(1)}L`;
  if (inr >= 1000) return `₹${(inr / 1000).toFixed(1)}k`;
  return `₹${inr.toFixed(0)}`;
};

const PaymentTrendChart = ({ trend = [], granularity = "monthly" }) => {
  const maxVal = Math.max(1, ...trend.map((t) => Number(t.grossAmount || 0)));

  return (
    <div className={`${styles.panel} ${styles.analyticsWide}`}>
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>
          Collection Trend ({granularity.charAt(0).toUpperCase() + granularity.slice(1)} Grouping)
        </h3>
        <div className={styles.legendRow}>
          <span>
            <i className={styles.legendDot} style={{ background: "var(--navy)" }} />
            Gross Collection
          </span>
          <span>
            <i className={styles.legendDot} style={{ background: "var(--gold)" }} />
            Net Collection
          </span>
        </div>
      </div>

      {trend.length === 0 ? (
        <EmptyState
          title="No successful collections in this timeline"
          message="Adjust the timeline or filters above to inspect collection trends."
        />
      ) : (
        <div className={styles.trendChartWrap}>
          <div className={styles.trendColumns}>
            {trend.map((item) => {
              const grossHeight = Math.max(4, Math.round((Number(item.grossAmount || 0) / maxVal) * 140));
              const netHeight = Math.max(
                item.netAmount > 0 ? 4 : 0,
                Math.round((Math.max(0, Number(item.netAmount || 0)) / maxVal) * 140)
              );
              const titleText = `${item.bucket}\nGross: ${formatPaise(item.grossAmount)}\nNet: ${formatPaise(item.netAmount)}\nCount: ${item.count}`;
              return (
                <div key={item.bucket} className={styles.trendCol} title={titleText}>
                  <span className={styles.trendAmount}>{formatCompactAmount(item.grossAmount)}</span>
                  <div className={styles.trendBarTrack}>
                    <div className={styles.trendBarGross} style={{ height: `${grossHeight}px` }} />
                    <div className={styles.trendBarNet} style={{ height: `${netHeight}px` }} />
                  </div>
                  <span className={styles.trendLabel}>{item.bucket}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentTrendChart;
