import styles from "./Loader.module.css";

const Loader = ({ fullPage = false, label = "Loading..." }) => (
  <div className={`${styles.loaderWrap} ${fullPage ? styles.fullPage : ""}`} role="status" aria-live="polite">
    <span className={styles.spinner} aria-hidden="true" />
    <span>{label}</span>
  </div>
);

export default Loader;
