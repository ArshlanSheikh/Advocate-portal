import styles from "./EmptyState.module.css";

const EmptyState = ({ title = "No records found", message = "Try adjusting your filters.", action = null }) => (
  <div className={styles.empty}>
    <strong>{title}</strong>
    <p style={{ margin: "0 0 12px", fontSize: 13 }}>{message}</p>
    {action}
  </div>
);

export default EmptyState;
