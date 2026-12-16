import { useState } from "react";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Pagination from "../../../components/common/Pagination/Pagination.jsx";
import MemberPreview from "../../../components/public/MemberPreview/MemberPreview.jsx";
import styles from "../PublicPages.module.css";

const PRACTICE_AREAS = ["all", "Constitutional", "Civil", "Criminal", "Corporate", "Taxation", "Family"];

const Directory = () => {
  const [search, setSearch] = useState("");
  const [practiceArea, setPracticeArea] = useState("all");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 350);

  const { data, loading, error } = useFetch(
    (signal) =>
      publicService.getDirectory({ search: debouncedSearch, practiceArea, page, limit: 12 }, signal),
    [debouncedSearch, practiceArea, page]
  );

  const items = data?.items || [];
  const meta = data?.pagination || { page: 1, totalPages: 1 };

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Public Advocate Roll</span>
          <h1>Advocate Member Directory</h1>
          <p>
            Search verified advocates enrolled with the District Bar Association. Only profiles marked
            visible by members are listed here.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup} style={{ flex: "1 1 280px", maxWidth: 420 }}>
              <input
                className="field"
                type="search"
                placeholder="Search by advocate name, enrollment ID, or chamber..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className={styles.filterGroup}>
              {PRACTICE_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  className={`btn btn-sm ${practiceArea === area ? "btn-primary" : "btn-outline"}`}
                  onClick={() => {
                    setPracticeArea(area);
                    setPage(1);
                  }}
                >
                  {area === "all" ? "All Areas" : area}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <Loader label="Searching advocate directory..." />
          ) : error ? (
            <EmptyState title="Unable to load directory" message={error} />
          ) : items.length === 0 ? (
            <EmptyState title="No advocates found" message="Try broadening your search or filter selection." />
          ) : (
            <MemberPreview members={items} />
          )}

          <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
        </div>
      </section>
    </div>
  );
};

export default Directory;
