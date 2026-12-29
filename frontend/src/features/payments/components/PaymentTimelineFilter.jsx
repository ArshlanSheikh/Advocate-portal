import styles from "../styles/PaymentDashboard.module.css";

const TIMELINE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This Week" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_year", label: "This Year" },
  { value: "custom", label: "Custom Date Range" },
  { value: "all_time", label: "All Time" },
];

const PaymentTimelineFilter = ({
  timeline,
  startDate,
  endDate,
  onTimelineChange,
  onCustomDatesChange,
}) => {
  return (
    <section className={styles.panel} aria-label="Global timeline filter">
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Global Reporting Timeline</h2>
      </div>

      <div className={styles.timelineRow}>
        {TIMELINE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`${styles.timelineChip} ${
              timeline === opt.value ? styles.timelineChipActive : ""
            }`}
            onClick={() => onTimelineChange(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {timeline === "custom" && (
        <div className={styles.customDateRow}>
          <label style={{ fontSize: 12.5, fontWeight: 700 }}>
            From:
            <input
              type="date"
              className="field"
              style={{ marginLeft: 6, width: "auto" }}
              value={startDate}
              onChange={(e) => onCustomDatesChange({ startDate: e.target.value, endDate })}
            />
          </label>
          <label style={{ fontSize: 12.5, fontWeight: 700 }}>
            To:
            <input
              type="date"
              className="field"
              style={{ marginLeft: 6, width: "auto" }}
              value={endDate}
              onChange={(e) => onCustomDatesChange({ startDate, endDate: e.target.value })}
            />
          </label>
        </div>
      )}
    </section>
  );
};

export default PaymentTimelineFilter;
