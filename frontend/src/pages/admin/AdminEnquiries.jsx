import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminEnquiries = () => {
  const [statusFilter, setStatusFilter] = useState("all");
  const { data, loading, error, refetch } = useFetch(
    (signal) => adminService.getEnquiries({ status: statusFilter }, signal),
    [statusFilter]
  );

  const handleStatusUpdate = async (id, status) => {
    await adminService.updateEnquiry(id, { status });
    refetch();
  };

  const enquiries = data?.enquiries || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Contact Enquiries</h1>
          <p>Messages submitted via the public Bar Secretariat contact form.</p>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.toolbar}>
          <select
            className="field"
            style={{ width: 200 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Enquiries</option>
            <option value="new">New</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={enquiries}
          columns={[
            {
              key: "name",
              header: "Sender",
              render: (q) => (
                <div>
                  <strong>{q.name}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{q.email} {q.mobile ? `• ${q.mobile}` : ""}</div>
                </div>
              ),
            },
            {
              key: "subject",
              header: "Enquiry",
              render: (q) => (
                <div>
                  <strong>{q.subject}</strong>
                  <div style={{ fontSize: 12.5, color: "var(--ink)" }}>{q.message}</div>
                </div>
              ),
            },
            { key: "createdAt", header: "Received", render: (q) => formatDate(q.createdAt) },
            {
              key: "status",
              header: "Status",
              render: (q) => (
                <span className={`status-pill status-pill--${getStatusVariant(q.status)}`}>
                  {q.status}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Update",
              render: (q) => (
                <select
                  className="field"
                  style={{ minHeight: 34, padding: "4px 8px", width: 135 }}
                  value={q.status}
                  onChange={(e) => handleStatusUpdate(q._id, e.target.value)}
                >
                  <option value="new">New</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                </select>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
};

export default AdminEnquiries;
