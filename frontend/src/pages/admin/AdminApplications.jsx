import { useState } from "react";
import { useAuth } from "../../hooks/useAuth.js";
import { hasPermission } from "../../constants/roles.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import { memberService } from "../../services/memberService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminApplications = () => {
  const { user } = useAuth();
  const canApprove = hasPermission(user, "membership:approve");
  const canVerifyDocs = hasPermission(user, "document:verify");

  const [statusFilter, setStatusFilter] = useState("all");
  const { data, loading, error, refetch } = useFetch(
    (signal) => adminService.getApplications({ status: statusFilter }, signal),
    [statusFilter]
  );
  const {
    data: docsData,
    loading: docsLoading,
    refetch: refetchDocs,
  } = useFetch((signal) => adminService.getPendingDocuments({}, signal), []);

  const [selectedApp, setSelectedApp] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const applications = data?.applications || [];
  const pendingDocs = docsData?.documents || [];

  const handleReview = async (decision) => {
    if (!selectedApp) return;
    if (decision === "rejected" && !remarks.trim()) {
      setBanner({ type: "err", text: "Please provide remarks when rejecting an application." });
      return;
    }
    setSubmitting(true);
    setBanner({ type: "", text: "" });
    try {
      await adminService.reviewApplication(selectedApp._id, { decision, remarks });
      setBanner({ type: "ok", text: `Application ${selectedApp.applicationNumber} ${decision}.` });
      setSelectedApp(null);
      setRemarks("");
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Review failed." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyDoc = async (docId, status) => {
    try {
      await adminService.verifyDocument(docId, {
        status,
        remarks: status === "rejected" ? "Document unclear or invalid" : "Verified by Secretariat",
      });
      setBanner({ type: "ok", text: `Document marked ${status}.` });
      refetchDocs();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to verify document." });
    }
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Membership Applications &amp; Document Verification</h1>
          <p>Review advocate enrollment applications, inspect submitted documents, and issue Bar IDs.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {/* <section className={styles.panel}> */}

<section className={`${styles.panel} ${styles.applicationsPanel}`}>

        <div className={styles.toolbar}>
          <h2 style={{ margin: 0 }}>Applications Queue</h2>
          <select
            className="field"
            style={{ width: 200 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={applications}
          emptyTitle="No membership applications"
          columns={[
            { key: "applicationNumber", header: "App No.", render: (r) => <strong>{r.applicationNumber}</strong> },
            {
              key: "applicant",
              header: "Applicant",
              render: (r) => (
                <div>
                  <strong>{r.userId?.fullName || "—"}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{r.userId?.email}</div>
                </div>
              ),
            },
            { key: "category", header: "Category", render: (r) => r.categoryId?.name || "—" },
            { key: "createdAt", header: "Submitted", render: (r) => formatDate(r.createdAt) },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <span className={`status-pill status-pill--${getStatusVariant(r.status)}`}>
                  {r.status}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Review",
              render: (r) =>
                canApprove && ["submitted", "under_review", "payment_pending"].includes(r.status) ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      setSelectedApp(r);
                      setRemarks("");
                    }}
                  >
                    Review
                  </button>
                ) : (
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>{r.reviewRemarks || "—"}</span>
                ),
            },
          ]}
        />
      </section>

      {/* <section className={styles.panel}> */}

<section className={`${styles.panel} ${styles.documentsPanel}`}>

        <h2>Pending Verification Documents</h2>
        <DataTable
          loading={docsLoading}
          rows={pendingDocs}
          emptyTitle="No pending documents"
          columns={[
            { key: "originalName", header: "Document", render: (r) => <strong>{r.originalName}</strong> },
            { key: "documentType", header: "Type" },
            { key: "user", header: "Member", render: (r) => r.userId?.fullName || r.userId?.email || "—" },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <span className={`status-pill status-pill--${getStatusVariant(r.verificationStatus)}`}>
                  {r.verificationStatus}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              render: (r) => (
                <div className={styles.actionsCell}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => memberService.openDocumentDownload(r._id, r.originalName)}
                  >
                    Inspect File
                  </button>
                  {canVerifyDocs && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleVerifyDoc(r._id, "verified")}
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleVerifyDoc(r._id, "rejected")}
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      </section>

      <Modal
        isOpen={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        title={`Review Application ${selectedApp?.applicationNumber || ""}`}
      >
        {selectedApp && (
          <div className={styles.formGrid}>
            <div><strong>Applicant:</strong> {selectedApp.userId?.fullName} ({selectedApp.userId?.email})</div>
            <div><strong>Category:</strong> {selectedApp.categoryId?.name}</div>
            <div><strong>Notes:</strong> {selectedApp.notes || "None"}</div>
            <div className={styles.labelGroup}>
              <label>Reviewer Remarks (required on rejection)</label>
              <textarea
                className="field"
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => handleReview("approved")}
              >
                Approve &amp; Issue Bar ID
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={submitting}
                onClick={() => handleReview("rejected")}
              >
                Reject Application
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminApplications;
