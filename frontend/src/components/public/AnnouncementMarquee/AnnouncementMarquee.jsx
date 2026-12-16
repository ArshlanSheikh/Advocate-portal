import styles from "./AnnouncementMarquee.module.css";

const AnnouncementMarquee = ({ notices = [], onSelectNotice }) => {
  if (!notices.length) return null;

  const renderGroup = (ariaHidden = false) => (
    <div className={styles.group} aria-hidden={ariaHidden}>
      {notices.map((n) => (
        <button
          key={`${ariaHidden ? "dup" : "main"}-${n.id || n._id || n.title}`}
          type="button"
          className={styles.item}
          tabIndex={ariaHidden ? -1 : 0}
          onClick={() => onSelectNotice?.(n)}
        >
          <span className={styles.sep} />
          {n.title}
        </button>
      ))}
    </div>
  );

  return (
    <div className={styles.bar} role="region" aria-label="Latest Updates">
      <div className={styles.wrap}>
        <div className={styles.label}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          <span>Latest Updates</span>
        </div>
        <div className={styles.viewport}>
          <div className={styles.track}>
            {renderGroup(false)}
            {renderGroup(true)}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnnouncementMarquee;
