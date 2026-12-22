import { useState } from "react";
import { ROLES, USER_PORTAL_ROLES, ROLE_LABELS } from "../../../constants/roles.js";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import Pagination from "../../../components/common/Pagination/Pagination.jsx";
import UserDirectoryGrid from "../../../components/public/UserDirectoryGrid/UserDirectoryGrid.jsx";
import styles from "../PublicPages.module.css";

const PRACTICE_AREAS = ["all", "Constitutional", "Civil", "Criminal", "Corporate", "Taxation", "Family"];

const Directory = () => {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [practiceArea, setPracticeArea] = useState("all");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search, 350);

  const { data, loading, error } = useFetch(
    (signal) =>
      publicService.getDirectory(
        {
          search: debouncedSearch,
          role: roleFilter,
          practiceArea: roleFilter === ROLES.ADVOCATE || roleFilter === "all" ? practiceArea : "all",
          page,
          limit: 12,
        },
        signal
      ),
    [debouncedSearch, roleFilter, practiceArea, page]
  );

  const items = data?.users || [];
  const meta = { page: data?.page || 1, totalPages: data?.totalPages || 1 };

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Public Court &amp; Bar Roll</span>
          <h1>User Directory</h1>
          <p>
            Search verified Advocates, Clerks, Typists, and Stamp Vendors associated with the District Bar
            Association. Only profiles marked visible by users are listed here.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup} style={{ flex: "1 1 260px", maxWidth: 380 }}>
              <input
                className="field"
                type="search"
                placeholder="Search by name, enrollment ID, court, or chamber..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className={styles.filterGroup}>
              <button
                type="button"
                className={`btn btn-sm ${roleFilter === "all" ? "btn-primary" : "btn-outline"}`}
                onClick={() => {
                  setRoleFilter("all");
                  setPage(1);
                }}
              >
                All Designations
              </button>
              {USER_PORTAL_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`btn btn-sm ${roleFilter === r ? "btn-primary" : "btn-outline"}`}
                  onClick={() => {
                    setRoleFilter(r);
                    setPage(1);
                  }}
                >
                  {ROLE_LABELS[r] || r}
                </button>
              ))}
            </div>

            {(roleFilter === "all" || roleFilter === ROLES.ADVOCATE) && (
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
            )}
          </div>

          {loading ? (
            <Loader label="Searching user directory..." />
          ) : error ? (
            <EmptyState title="Unable to load directory" message={error} />
          ) : items.length === 0 ? (
            <EmptyState title="No users found" message="Try broadening your search or filter selection." />
          ) : (
            <UserDirectoryGrid users={items} />
          )}

          <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
        </div>
      </section>
    </div>
  );
};

export default Directory;
