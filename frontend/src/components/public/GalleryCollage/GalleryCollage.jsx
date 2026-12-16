import { useEffect, useState } from "react";
import Modal from "../../common/Modal/Modal.jsx";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "./GalleryCollage.module.css";

const SPAN_CLASS_MAP = {
  "c-1": styles.c1,
  "c-2": styles.c2,
  "c-3": styles.c3,
  "c-4": styles.c4,
  "c-5": styles.c5,
  "c-6": styles.c6,
  "c-7": styles.c7,
};

const GalleryCollage = ({ items = [] }) => {
  const [activeIndex, setActiveIndex] = useState(null);

  const hasOpen = activeIndex !== null && items[activeIndex];

  useEffect(() => {
    if (!hasOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") {
        setActiveIndex((prev) => (prev === 0 ? items.length - 1 : prev - 1));
      } else if (e.key === "ArrowRight") {
        setActiveIndex((prev) => (prev + 1) % items.length);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasOpen, items.length]);

  const currentItem = hasOpen ? items[activeIndex] : null;

  return (
    <>
      <div className={styles.collage}>
        {items.map((item, idx) => {
          const hint = item.collageSpanHint || `c-${(idx % 7) + 1}`;
          const spanClass = SPAN_CLASS_MAP[hint] || "";
          return (
            <button
              key={item._id || `${item.title}-${idx}`}
              type="button"
              className={`${styles.item} ${spanClass}`}
              onClick={() => setActiveIndex(idx)}
              aria-label={`Preview photo: ${item.title}`}
            >
              <img src={resolveMediaUrl(item.imageUrl, "/images/bar-ceremony.jpg")} alt={item.title} loading="lazy" />
              <span className={styles.caption}>
                {item.caption ? `${item.caption} · ` : ""}
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      <Modal
        isOpen={Boolean(currentItem)}
        onClose={() => setActiveIndex(null)}
        title={currentItem?.title || "Gallery Preview"}
        maxWidth={820}
      >
        {currentItem && (
          <div>
            <img
              src={resolveMediaUrl(currentItem.imageUrl, "/images/bar-ceremony.jpg")}
              alt={currentItem.title}
              className={styles.lightboxImg}
            />
            <div className={styles.lightboxMeta}>
              <p>
                {currentItem.caption || "Association Archive"} ({activeIndex + 1} / {items.length})
              </p>
              <div className={styles.lightboxNav}>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setActiveIndex((prev) => (prev === 0 ? items.length - 1 : prev - 1))}
                >
                  &larr; Prev
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % items.length)}
                >
                  Next &rarr;
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default GalleryCollage;
