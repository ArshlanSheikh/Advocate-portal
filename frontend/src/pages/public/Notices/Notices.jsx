import { useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Pagination from "../../../components/common/Pagination/Pagination.jsx";
import { formatDate, resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const NOTICE_CATEGORIES = ["", "general", "election", "holiday", "seminar", "circular", "welfare"];

const Notices = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 350);

  const { data, loading, error } = useFetch(
    (signal) => publicService.getNotices({ search: debouncedSearch, category, page, limit: 10 }, signal),
    [debouncedSearch, category, page]
  );

  const items = data?.items || [];
  const meta = data?.pagination || { page: 1, totalPages: 1 };

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Official Gazette &amp; Registry</span>
          <h1>Notices &amp; Circulars</h1>
          <p>Published Bar circulars, election notifications, court recess rosters, and member advisories.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup} style={{ flex: "1 1 280px", maxWidth: 420 }}>
              <input
                className="field"
                type="search"
                placeholder="Search notices by title or keyword..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className={styles.filterGroup}>
              {NOTICE_CATEGORIES.map((cat) => (
                <button
                  key={cat || "all"}
                  type="button"
                  className={`btn btn-sm ${category === cat ? "btn-primary" : "btn-outline"}`}
                  onClick={() => {
                    setCategory(cat);
                    setPage(1);
                  }}
                >
                  {cat ? cat.charAt(0).toUpperCase() + cat.slice(1) : "All"}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <Loader label="Loading official notices..." />
          ) : error ? (
            <EmptyState title="Unable to load notices" message={error} />
          ) : items.length === 0 ? (
            <EmptyState title="No notices matched" message="Try clearing the search query or selecting All." />
          ) : (
            <div className={styles.gridTwo}>
              {items.map((notice) => (
                <article key={notice._id} className={styles.noticeCard}>
                  <img
                    src={resolveMediaUrl(notice.thumbnailUrl, "/images/notice-doc-thumb.svg")}
                    alt={notice.title}
                    loading="lazy"
                  />
                  <div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--muted)" }}>
                        {formatDate(notice.publishedAt)}
                      </span>
                      <span className={`status-pill ${notice.isPriority ? "status-pill--danger" : "status-pill--neutral"}`}>
                        {notice.isPriority ? "Priority" : notice.category}
                      </span>
                    </div>
                    <h3>{notice.title}</h3>
                    <p>{notice.summary}</p>
                    <Link to={`${PATHS.NOTICES}/${notice._id}`} className="btn btn-sm btn-outline">
                      Read Notice &rarr;
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}

          <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
        </div>
      </section>
    </div>
  );
};

export default Notices;
