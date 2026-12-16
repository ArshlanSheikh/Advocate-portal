import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { formatDate } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminAuditLogs = () => {
  const [page, setPage] = useState(1);
  const { data, loading, error } = useFetch(
    (signal) => adminService.getAuditLogs({ page, limit: 20 }, signal),
    [page]
  );

  const logs = data?.logs || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Administrative Audit Logs</h1>
          <p>Immutable log of role updates, membership approvals, refunds, document checks, and settings changes.</p>
        </div>
      </div>

      <section className={styles.panel}>
        <DataTable
          loading={loading}
          error={error}
          rows={logs}
          page={data?.page || 1}
          totalPages={data?.totalPages || 1}
          onPageChange={setPage}
          columns={[
            { key: "createdAt", header: "Timestamp", render: (l) => formatDate(l.createdAt) },
            {
              key: "actor",
              header: "Actor",
              render: (l) => (
                <div>
                  <strong>{l.actorId?.fullName || "System"}</strong>
                  <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{l.actorRole}</div>
                </div>
              ),
            },
            { key: "action", header: "Action", render: (l) => <code>{l.action}</code> },
            { key: "target", header: "Collection", render: (l) => l.targetCollection || "—" },
            {
              key: "changesSummary",
              header: "Summary",
              render: (l) => (
                <code style={{ fontSize: 11.5 }}>
                  {l.changesSummary ? JSON.stringify(l.changesSummary) : "—"}
                </code>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
};

export default AdminAuditLogs;
