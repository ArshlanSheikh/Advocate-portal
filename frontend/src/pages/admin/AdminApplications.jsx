import { useState } from "react";
import { useAuth } from "../../hooks/useAuth.js";
import {
  ROLES,
  USER_PORTAL_ROLES,
  ROLE_LABELS,
  hasPermission,
} from "../../constants/roles.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import { userService } from "../../services/userService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminApplications = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const canViewRegistrations = hasPermission(user, "user:read_all");
  const canManageRegistrations = hasPermission(user, "user:manage_status");
  const canVerifyDocs = hasPermission(user, "document:verify");
  const assignableRoles = isSuperAdmin ? Object.values(ROLES) : USER_PORTAL_ROLES;

  const [activeCategory, setActiveCategory] = useState(
    canViewRegistrations ? "registration" : "documents"
  );

  // Category 1: User Registration Applications state
  const [regSearch, setRegSearch] = useState("");
  const [regStatusFilter, setRegStatusFilter] = useState("all");
  const [regPage, setRegPage] = useState(1);
  const debouncedRegSearch = useDebounce(regSearch, 300);

  const {
    data: regData,
    loading: regLoading,
    error: regError,
    refetch: refetchRegistrations,
  } = useFetch(
    (signal) =>
      canViewRegistrations
        ? adminService.getRegistrationApplications(
            {
              search: debouncedRegSearch,
              status: regStatusFilter,
              page: regPage,
              limit: 15,
            },
            signal
          )
        : Promise.resolve({ applications: [], total: 0, page: 1, totalPages: 1 }),
    [canViewRegistrations, debouncedRegSearch, regStatusFilter, regPage]
  );

  const [selectedReg, setSelectedReg] = useState(null);
  const [approvedRole, setApprovedRole] = useState(ROLES.ADVOCATE);
  const [rejectionReason, setRejectionReason] = useState("");
  const [regModalError, setRegModalError] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Category 2: Pending Verification Documents state
  const {
    data: docsData,
    loading: docsLoading,
    refetch: refetchDocs,
  } = useFetch(
    (signal) =>
      canVerifyDocs
        ? adminService.getPendingDocuments({}, signal)
        : Promise.resolve({ documents: [] }),
    [canVerifyDocs]
  );

  const [banner, setBanner] = useState({ type: "", text: "" });

  const regApplications = regData?.applications || [];
  const pendingDocs = docsData?.documents || [];

  const openRegDetails = async (appRow) => {
    setBanner({ type: "", text: "" });
    setRegModalError("");
    setSelectedReg(appRow);
    setApprovedRole(appRow.requestedRole || appRow.role || ROLES.ADVOCATE);
    setRejectionReason(appRow.approvalMetadata?.rejectionReason || "");
    try {
      const detail = await adminService.getRegistrationApplicationById(appRow._id);
      if (detail?.application) {
        setSelectedReg({
          ...detail.application,
          profile: detail.profile || appRow.profile || null,
        });
      }
    } catch {
      // Keep row data if detail refresh fails
    }
  };

  const handleRegDecision = async (decision) => {
    if (!selectedReg) return;
    if (decision === "rejected" && !rejectionReason.trim()) {
      setRegModalError("Please enter a rejection reason before rejecting a registration application.");
      return;
    }

    setRegSubmitting(true);
    setRegModalError("");
    setBanner({ type: "", text: "" });
    try {
      if (decision === "approved") {
        await adminService.approveRegistrationApplication(selectedReg._id, { approvedRole });
        setBanner({
          type: "ok",
          text: `${selectedReg.fullName} approved as ${ROLE_LABELS[approvedRole] || approvedRole} and moved to Users.`,
        });
      } else {
        await adminService.rejectRegistrationApplication(selectedReg._id, {
          reason: rejectionReason.trim(),
        });
        setBanner({
          type: "ok",
          text: `Registration application for ${selectedReg.fullName} rejected.`,
        });
      }
      setSelectedReg(null);
      setRejectionReason("");
      refetchRegistrations();
    } catch (err) {
      setRegModalError(err.message || "Unable to process registration application.");
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleVerifyDoc = async (docId, status) => {
    try {
      await adminService.verifyDocument(docId, {
        verificationStatus: status,
        rejectionReason: status === "rejected" ? "Document unclear or invalid" : "",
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
        <div className={styles.pageHeaderContent}>
          <span className={styles.pageEyebrow}>Registry Governance</span>
          <h1>Applications Management</h1>
          <p>
            Approve or reject incoming User Registration Applications and verify member supporting documents.
          </p>
        </div>

        <div
          className={styles.pageHeaderActions}
          role="tablist"
          aria-label="Application categories"
        >
          {canViewRegistrations && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === "registration"}
              className={`btn btn-sm ${
                activeCategory === "registration" ? "btn-primary" : "btn-outline"
              }`}
              onClick={() => {
                setActiveCategory("registration");
                setBanner({ type: "", text: "" });
              }}
            >
              User Registration Applications
            </button>
          )}
          {canVerifyDocs && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === "documents"}
              className={`btn btn-sm ${
                activeCategory === "documents" ? "btn-primary" : "btn-outline"
              }`}
              onClick={() => {
                setActiveCategory("documents");
                setBanner({ type: "", text: "" });
              }}
            >
              Verification Documents ({pendingDocs.length})
            </button>
          )}
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {activeCategory === "registration" && canViewRegistrations && (
        <section className={`${styles.panel} ${styles.applicationsPanel}`}>
          <div className={styles.toolbar}>
            <h2 style={{ margin: 0 }}>User Registration Applications</h2>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input
                className="field"
                type="search"
                style={{ width: 250 }}
                placeholder="Search name, email, mobile..."
                value={regSearch}
                onChange={(e) => {
                  setRegSearch(e.target.value);
                  setRegPage(1);
                }}
              />
              <select
                className="field"
                style={{ width: 200 }}
                value={regStatusFilter}
                onChange={(e) => {
                  setRegStatusFilter(e.target.value);
                  setRegPage(1);
                }}
              >
                <option value="all">All Applications</option>
                <option value="PENDING">Pending Review</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>

          <DataTable
            loading={regLoading}
            error={regError}
            rows={regApplications}
            page={regData?.page || 1}
            totalPages={regData?.totalPages || 1}
            onPageChange={setRegPage}
            emptyTitle="No user registration applications found"
            columns={[
              {
                key: "fullName",
                header: "Full Name",
                render: (r) => <strong>{r.fullName}</strong>,
              },
              {
                key: "requestedRole",
                header: "Requested Designation",
                render: (r) => (
                  <span>{ROLE_LABELS[r.requestedRole || r.role] || r.requestedRole || r.role}</span>
                ),
              },
              {
                key: "email",
                header: "Email",
                render: (r) => r.email,
              },
              {
                key: "mobile",
                header: "Mobile Number",
                render: (r) => (
                  <div>
                    <div>{r.mobile}</div>
                    {r.isMobileVerified && (
                      <div style={{ fontSize: 11, color: "var(--green)", fontWeight: 700 }}>
                        OTP Verified
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: "createdAt",
                header: "Application Date",
                render: (r) => formatDate(r.createdAt),
              },
              {
                key: "applicationStatus",
                header: "Application Status",
                render: (r) => (
                  <span className={`status-pill status-pill--${getStatusVariant(r.applicationStatus)}`}>
                    {r.applicationStatus}
                  </span>
                ),
              },
              {
                key: "actions",
                header: "Actions",
                render: (r) => (
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      r.applicationStatus === "PENDING" ? "btn-primary" : "btn-outline"
                    }`}
                    onClick={() => openRegDetails(r)}
                  >
                    {r.applicationStatus === "PENDING" && canManageRegistrations
                      ? "Review"
                      : "View Details"}
                  </button>
                ),
              },
            ]}
          />
        </section>
      )}

      {activeCategory === "documents" && canVerifyDocs && (
        <section className={`${styles.panel} ${styles.documentsPanel}`}>
          <h2>Pending Verification Documents</h2>
          <DataTable
            loading={docsLoading}
            rows={pendingDocs}
            emptyTitle="No pending documents"
            columns={[
              { key: "originalName", header: "Document", render: (r) => <strong>{r.originalName}</strong> },
              { key: "documentType", header: "Type" },
              { key: "user", header: "User", render: (r) => r.userId?.fullName || r.userId?.email || "—" },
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
                      onClick={() => userService.openDocumentDownload(r._id, r.originalName)}
                    >
                      Inspect File
                    </button>
                    {canVerifyDocs && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleVerifyDoc(r._id, "approved")}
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
      )}

      {/* User Registration Application Details & Review Modal */}
      <Modal
        isOpen={Boolean(selectedReg)}
        onClose={() => setSelectedReg(null)}
        title={`Registration Application — ${selectedReg?.fullName || ""}`}
      >
        {selectedReg && (
          <div className={styles.formGrid}>
            {regModalError && (
              <div className={styles.bannerErr} style={{ margin: 0 }}>
                {regModalError}
              </div>
            )}
            <div>
              <strong>Full Name:</strong> {selectedReg.fullName}
            </div>
            <div>
              <strong>Requested Designation:</strong>{" "}
              {ROLE_LABELS[selectedReg.requestedRole || selectedReg.role] ||
                selectedReg.requestedRole ||
                selectedReg.role}
            </div>
            <div>
              <strong>Email:</strong> {selectedReg.email}
            </div>
            <div>
              <strong>Mobile Number:</strong> {selectedReg.mobile}{" "}
              {selectedReg.isMobileVerified ? "(OTP Verified)" : "(Unverified)"}
            </div>
            <div>
              <strong>Application Date:</strong> {formatDate(selectedReg.createdAt)}
            </div>
            <div>
              <strong>Application Status:</strong>{" "}
              <span
                className={`status-pill status-pill--${getStatusVariant(
                  selectedReg.applicationStatus
                )}`}
              >
                {selectedReg.applicationStatus}
              </span>
            </div>

            {selectedReg.approvalMetadata?.reviewedAt && (
              <div>
                <strong>Reviewed On:</strong> {formatDate(selectedReg.approvalMetadata.reviewedAt)}{" "}
                {selectedReg.approvalMetadata?.reviewedBy?.fullName
                  ? `by ${selectedReg.approvalMetadata.reviewedBy.fullName}`
                  : ""}
              </div>
            )}

            {selectedReg.applicationStatus === "APPROVED" && (
              <div>
                <strong>Approved Role:</strong>{" "}
                {ROLE_LABELS[selectedReg.role] || selectedReg.role}
              </div>
            )}

            {selectedReg.applicationStatus === "REJECTED" &&
              selectedReg.approvalMetadata?.rejectionReason && (
                <div className={styles.bannerErr} style={{ margin: 0 }}>
                  <strong>Rejection Reason:</strong>{" "}
                  {selectedReg.approvalMetadata.rejectionReason}
                </div>
              )}

            {canManageRegistrations &&
              ["PENDING", "REJECTED"].includes(selectedReg.applicationStatus) && (
                <>
                  <div className={styles.labelGroup}>
                    <label htmlFor="approve-role-select">Approved Role</label>
                    <select
                      id="approve-role-select"
                      className="field"
                      value={approvedRole}
                      onChange={(e) => setApprovedRole(e.target.value)}
                    >
                      {assignableRoles.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r] || r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.labelGroup}>
                    <label htmlFor="reg-rejection-reason">
                      Rejection Reason (required if rejecting)
                    </label>
                    <textarea
                      id="reg-rejection-reason"
                      className="field"
                      rows={3}
                      placeholder="Enter specific reason for rejecting this application"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={regSubmitting}
                      onClick={() => handleRegDecision("approved")}
                    >
                      {regSubmitting ? "Processing..." : "Approve Registration"}
                    </button>
                    {selectedReg.applicationStatus !== "REJECTED" && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={regSubmitting}
                        onClick={() => handleRegDecision("rejected")}
                      >
                        Reject Registration
                      </button>
                    )}
                  </div>
                </>
              )}
          </div>
        )}
      </Modal>

    </div>
  );
};

export default AdminApplications;
