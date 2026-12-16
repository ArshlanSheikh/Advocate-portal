import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { STATIC_NOTICES } from "../../../data/staticNotices.js";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Modal from "../../../components/common/Modal/Modal.jsx";
import noticeStyles from "../../../components/public/VerticalNotices/VerticalNotices.module.css";
import styles from "../PublicPages.module.css";

const NOTICE_CATEGORIES = ["", "general", "election", "holiday", "seminar", "circular", "welfare"];

const Notices = () => {
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get("category") || "";
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(
    NOTICE_CATEGORIES.includes(initialCategory) ? initialCategory : ""
  );
  const [activeNotice, setActiveNotice] = useState(null);

  const filtered = STATIC_NOTICES.filter((n) => {
    const matchesCat = !category || n.category === category;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Official Gazette &amp; Registry</span>
          <h1>Notices &amp; Circulars</h1>
          <p>Bar circulars, General Body schedules, election rolls, and court holiday rosters.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup} style={{ flex: "1 1 280px", maxWidth: 420 }}>
              <label htmlFor="notice-search" className="sr-only">Search notices</label>
              <input
                id="notice-search"
                className="field"
                type="search"
                placeholder="Search notices..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className={styles.filterGroup}>
              {NOTICE_CATEGORIES.map((cat) => (
                <button
                  key={cat || "all"}
                  type="button"
                  className={`btn btn-sm ${category === cat ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : "All"}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="No notices matched" message="Try clearing the search query or selecting All." />
          ) : (
            <div className={noticeStyles.listCard}>
              {filtered.map((n) => (
                <article
                  key={n.id}
                  className={`${noticeStyles.card} ${n.isPriority ? noticeStyles.priority : ""}`}
                >
                  <div className={noticeStyles.datebox} aria-hidden="true">
                    <b>{n.desktopDay}</b>
                    <small>{n.desktopMonth}</small>
                  </div>
                  <div className={noticeStyles.body}>
                    <div className={noticeStyles.mobileMeta}>
                      {n.dateLabel}
                      {n.categoryLabel ? ` \u2022 ${n.categoryLabel}` : ""}
                    </div>
                    <span className={`${noticeStyles.desktopTag} ${n.isPriority ? noticeStyles.tagUrgent : ""}`}>
                      {n.isPriority ? `Urgent \u2022 ${n.categoryLabel}` : n.categoryLabel}
                    </span>
                    <h3>{n.title}</h3>
                    <p>{n.summary}</p>
                    <button
                      type="button"
                      className={noticeStyles.readBtn}
                      onClick={() => setActiveNotice(n)}
                    >
                      Read More &rarr;
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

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

export default Notices;
