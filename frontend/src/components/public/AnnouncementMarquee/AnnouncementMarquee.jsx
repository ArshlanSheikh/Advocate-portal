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
          <span className={styles.sep} aria-hidden="true" />
          <span>{n.title}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className={styles.bar} role="region" aria-label="Latest Updates">
      <div className={styles.viewport}>
        <div className={styles.track}>
          {renderGroup(false)}
          {renderGroup(true)}
        </div>
      </div>
    </div>
  );
};

export default AnnouncementMarquee;
