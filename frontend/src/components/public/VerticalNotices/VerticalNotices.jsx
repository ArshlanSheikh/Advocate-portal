import { useState } from "react";
import { STATIC_NOTICES } from "../../../data/staticNotices.js";
import Modal from "../../common/Modal/Modal.jsx";
import styles from "./VerticalNotices.module.css";

const VerticalNotices = ({ notices = STATIC_NOTICES }) => {
  const [paused, setPaused] = useState(false);
  const [activeNotice, setActiveNotice] = useState(null);

  const renderSet = (dup = false) =>
    notices.map((n) => (
      <article
        key={`${dup ? "dup" : "orig"}-${n.id || n.title}`}
        className={`${styles.card} ${n.isPriority ? styles.priority : ""} ${dup ? styles.dupItem : ""}`}
        aria-hidden={dup}
      >
        <div className={styles.datebox} aria-hidden="true">
          <b>{n.desktopDay}</b>
          <small>{n.desktopMonth}</small>
        </div>

        <div className={styles.body}>
          <div className={styles.mobileMeta}>
            {n.dateLabel}
            {n.categoryLabel ? ` \u2022 ${n.categoryLabel}` : ""}
          </div>

          <span className={`${styles.desktopTag} ${n.isPriority ? styles.tagUrgent : ""}`}>
            {n.isPriority ? `Urgent \u2022 ${n.categoryLabel}` : n.categoryLabel}
          </span>

          <h3>{n.title}</h3>
          <p>{n.summary}</p>
          <button
            type="button"
            className={styles.readBtn}
            tabIndex={dup ? -1 : 0}
            onClick={() => setActiveNotice(n)}
          >
            Read More &rarr;
          </button>
        </div>
      </article>
    ));

  return (
    <div className={styles.wrapper}>
      <div className={styles.sliderCard}>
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

      <Modal
        isOpen={Boolean(activeNotice)}
        onClose={() => setActiveNotice(null)}
        title={activeNotice?.title || "Official Notice"}
        maxWidth={620}
      >
        {activeNotice && (
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>
              {activeNotice.dateLabel}
              {activeNotice.categoryLabel ? ` \u2022 ${activeNotice.categoryLabel}` : ""}
              {activeNotice.referenceNumber ? ` \u2022 Ref: ${activeNotice.referenceNumber}` : ""}
            </div>
            <p style={{ margin: 0, fontWeight: 600, color: "var(--navy2)" }}>
              {activeNotice.summary}
            </p>
            <p style={{ margin: 0, color: "var(--ink)", lineHeight: 1.65 }}>
              {activeNotice.content}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default VerticalNotices;
