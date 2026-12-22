import { useState } from "react";
import { ROLE_LABELS } from "../../constants/roles.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminDirectory = () => {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [banner, setBanner] = useState({ type: "", text: "" });
  const debouncedSearch = useDebounce(search, 350);

  const { data, loading, error, refetch } = useFetch(
    (signal) => adminService.getAllProfiles({ search: debouncedSearch, page, limit: 15 }, signal),
    [debouncedSearch, page]
  );

  const handleUpdate = async (profileId, patch) => {
    try {
      await adminService.updateDirectoryStatus(profileId, patch);
      setBanner({ type: "ok", text: "Directory profile moderation updated." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Update failed." });
    }
  };

  const profiles = data?.profiles || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>User Directory Moderation</h1>
          <p>Verify user credentials and moderate public directory listing visibility across all designations.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel}>
        <div className={styles.toolbar}>
          <input
            className="field"
            type="search"
            style={{ maxWidth: 340 }}
            placeholder="Search user name or enrollment number..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={profiles}
          page={data?.page || 1}
          totalPages={data?.totalPages || 1}
          onPageChange={setPage}
          columns={[
            
            
            {
              key: "fullName",
              header: "User",
              render: (p) => (
                <div>
                  <strong>{p.fullName}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    {ROLE_LABELS[p.userId?.role] || p.professionalDesignation || "User"} &bull; {p.userId?.email}
                  </div>
                </div>
              ),
            },
            { key: "enrollmentNumber", header: "Enrollment / ID" },
            {
              key: "verificationStatus",
              header: "Verification",
              render: (p) => (
                <span className={`status-pill status-pill--${getStatusVariant(p.verificationStatus)}`}>
                  {p.verificationStatus}
                </span>
              ),
            },
            {
              key: "showInDirectory",
              header: "Directory Listing",
              render: (p) =>
                p.publicVisibility?.showInDirectory ? (
                  <span className="status-pill status-pill--success">Visible</span>
                ) : (
                  <span className="status-pill status-pill--neutral">Hidden</span>
                ),
            },
            {
              key: "actions",
              header: "Moderation",
              render: (p) => (
                <div className={styles.actionsCell}>
                  {p.verificationStatus !== "verified" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => handleUpdate(p._id, { verificationStatus: "verified" })}
                    >
                      Verify Profile
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() =>
                      handleUpdate(p._id, {
                        showInDirectory: !p.publicVisibility?.showInDirectory,
                      })
                    }
                  >
                    {p.publicVisibility?.showInDirectory ? "Hide Listing" : "Show Listing"}
                  </button>
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
};

export default AdminDirectory;
