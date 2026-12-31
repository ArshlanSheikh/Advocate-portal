import { useEffect, useState } from "react";
import { STATIC_NOTICES } from "../../../data/staticNotices.js";
import Modal from "../../common/Modal/Modal.jsx";
import styles from "./VerticalNotices.module.css";

const STEP_INTERVAL_MS = 3800;

const VerticalNotices = ({
  notices = STATIC_NOTICES,
  paused,
  setPaused,
}) => {
  // const [paused, setPaused] = useState(false);
  const [startIndex, setStartIndex] = useState(0);
  const [shifting, setShifting] = useState(false);
  const [activeNotice, setActiveNotice] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const total = notices.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (total <= 3 || paused || activeNotice || reducedMotion) return;
    const timer = setInterval(() => {
      setShifting(true);
    }, STEP_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [total, paused, activeNotice, reducedMotion]);

  const handleTransitionEnd = () => {
    if (!shifting) return;
    setShifting(false);
    setStartIndex((prev) => (prev + 1) % total);
  };

  if (!total) return null;

  const visibleCount = reducedMotion ? total : Math.min(4, total);
  const visibleItems = Array.from({ length: visibleCount }, (_, offset) => {
    const idx = (startIndex + offset) % total;
    return { item: notices[idx], key: `${notices[idx].id || idx}-${offset}` };
  });

  return (
    <div
      className={styles.wrapper}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.sliderCard}>
        {!reducedMotion && (
          <div className={styles.bar}>
            <span>Live Notice Feed </span>
            <button
              type="button"
              className={`btn btn-sm btn-outline ${styles.PauseButton}`}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? "Resume Feed" : "Pause Feed"}
            </button>
          </div>
        )}
 {/* className={`btn btn-sm btn-outline ${styles.mobilePauseButton}`} */}
        <div className={styles.viewport}>
          <div
            className={`${styles.track} ${shifting ? styles.trackShifting : ""}`}
            onTransitionEnd={handleTransitionEnd}
          >
            {visibleItems.map(({ item, key }) => (
              <article
                key={key}
                className={`${styles.card} ${item.isPriority ? styles.priority : ""}`}
              >
                <div className={styles.metaRow}>
                  <span className={`${styles.category} ${item.isPriority ? styles.categoryUrgent : ""}`}>
                    {item.isPriority ? `Urgent \u2022 ${item.categoryLabel}` : item.categoryLabel}
                  </span>
                  <span className={styles.dateAccent}>{item.dateLabel}</span>
                </div>

                <div className={styles.contentBlock}>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                </div>

                <div className={styles.actionRow}>
                  <button
                    type="button"
                    className={styles.readBtn}
                    onClick={() => setActiveNotice(item)}
                  >
                    Read More &rarr;
                  </button>
                </div>
              </article>
            ))}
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
            <div style={{ fontSize: 13, color: "#a6751d", fontWeight: 700 }}>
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
