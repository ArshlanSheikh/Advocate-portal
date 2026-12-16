import { Link, useParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { formatDate, resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const NoticeDetail = () => {
  const { id } = useParams();
  const { data: notice, loading, error } = useFetch(
    (signal) => publicService.getNoticeById(id, signal),
    [id]
  );

  return (
    <section className="section">
      <div className="wrap">
        <div className={styles.detailWrap}>
          <Link to={PATHS.NOTICES} className={styles.backLink}>
            &larr; Back to All Notices
          </Link>

          {loading ? (
            <Loader label="Loading notice..." />
          ) : error || !notice ? (
            <EmptyState title="Notice not found" message={error || "This notice may have been archived."} />
          ) : (
            <article className="card">
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
                <span className={`status-pill ${notice.isPriority ? "status-pill--danger" : "status-pill--neutral"}`}>
                  {notice.isPriority ? "Priority" : notice.category}
                </span>
                <span style={{ fontSize: 13, color: "var(--muted)", fontWeight: 600 }}>
                  Published {formatDate(notice.publishedAt)}
                </span>
              </div>

              <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 14px" }}>
                {notice.title}
              </h1>

              {notice.thumbnailUrl && (
                <img
                  src={resolveMediaUrl(notice.thumbnailUrl, "/images/notice-doc-thumb.svg")}
                  alt={notice.title}
                  style={{
                    width: "100%",
                    maxHeight: 340,
                    objectFit: "cover",
                    borderRadius: 10,
                    marginBottom: 18,
                  }}
                />
              )}

              <p style={{ fontWeight: 600, color: "var(--navy2)", fontSize: 16 }}>{notice.summary}</p>
              <div style={{ whiteSpace: "pre-line", color: "var(--ink)", lineHeight: 1.75 }}>
                {notice.content}
              </div>

              {notice.attachmentUrl && (
                <div style={{ marginTop: 22, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
                  <a
                    href={resolveMediaUrl(notice.attachmentUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                  >
                    Download Official Circular ({notice.attachmentName || "PDF"})
                  </a>
                </div>
              )}
            </article>
          )}
        </div>
      </div>
    </section>
  );
};

export default NoticeDetail;
