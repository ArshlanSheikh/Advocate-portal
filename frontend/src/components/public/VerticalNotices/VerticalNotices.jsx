import { useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useAuth } from "../../../hooks/useAuth.js";
import styles from "./VerticalNotices.module.css";

const formatNoticeDate = (dateStr) => {
  const d = dateStr ? new Date(dateStr) : new Date();
  return {
    day: String(d.getDate()).padStart(2, "0"),
    month: d.toLocaleString("en-US", { month: "short" }).toUpperCase(),
  };
};

const VerticalNotices = ({ notices = [], onSelectNotice }) => {
  const [paused, setPaused] = useState(false);
  const { isAuthenticated } = useAuth();

  const renderSet = (dup = false) =>
    notices.map((n) => {
      const dt = formatNoticeDate(n.publishedAt || n.createdAt);
      return (
        <article
          key={`${dup ? "dup" : "orig"}-${n._id}`}
          className={`${styles.card} ${n.isPriority ? styles.priority : ""}`}
          aria-hidden={dup}
        >
          <div className={styles.datebox}>
            <b>{dt.day}</b>
            <small>{dt.month}</small>
          </div>
          <img
            src={n.thumbnailUrl || "/images/notice-doc-thumb.svg"}
            alt={dup ? "" : n.title}
            className={styles.thumb}
            loading="lazy"
          />
          <div className={styles.body}>
            <span className={`${styles.tag} ${n.isPriority ? styles.tagUrgent : ""}`}>
              {n.isPriority ? `Urgent • ${n.category}` : n.category}
            </span>
            <h3>{n.title}</h3>
            <p>{n.summary}</p>
            <button
              type="button"
              className={styles.readBtn}
              tabIndex={dup ? -1 : 0}
              onClick={() => onSelectNotice?.(n)}
            >
              Read More &rarr;
            </button>
          </div>
        </article>
      );
    });

  return (
    <div className={styles.grid}>
      <div className={`card ${styles.sliderCard}`}>
        <div className={styles.bar}>
          <span>Live Notice Feed (Hover to pause)</span>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Resume Feed" : "Pause Feed"}
          </button>
        </div>

        <div className={`${styles.viewport} ${paused ? styles.paused : ""}`}>
          <div className={styles.track}>
            {renderSet(false)}
            {notices.length > 1 && renderSet(true)}
          </div>
        </div>
      </div>

      <aside className={`card ${styles.quickPanel}`}>
        <h3>Member Quick Access</h3>
        <p>Frequently used services and important member links in one place.</p>
        <div className={styles.quickList}>
          <Link to={isAuthenticated ? PATHS.MEMBER_DASHBOARD : PATHS.LOGIN}>
            {isAuthenticated ? "Member dashboard" : "Member login / profile"}
          </Link>
          <Link to={isAuthenticated ? PATHS.MEMBER_PAYMENTS : PATHS.MEMBERSHIP_INFO}>
            Pay membership fee
          </Link>
          <Link to={PATHS.RESOURCES}>Official legal resources</Link>
          <Link to={PATHS.DIRECTORY}>Advocate directory</Link>
          <Link to={PATHS.CONTACT}>Member support</Link>
        </div>
      </aside>
    </div>
  );
};

export default VerticalNotices;
