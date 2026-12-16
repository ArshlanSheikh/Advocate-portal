import { useState } from "react";
import { Link } from "react-router-dom";
import { PATHS } from "../../constants/paths.js";
import { useFetch } from "../../hooks/useFetch.js";
import { memberService } from "../../services/memberService.js";
import { publicService } from "../../services/publicService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatCurrency, formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./MemberPages.module.css";

const MemberMembership = () => {
  const { data, loading, error, refetch } = useFetch((signal) => memberService.getMembership(signal), []);
  const { data: catData } = useFetch((signal) => publicService.getMembershipCategories(signal), []);
  const { data: docData } = useFetch((signal) => memberService.getDocuments(signal), []);

  const categories = catData?.categories || [];
  const documents = docData?.documents || [];

  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const handleApply = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setBanner({ type: "", text: "" });
    try {
      await memberService.submitApplication({
        categoryId: categoryId || categories[0]?._id,
        supportingDocumentIds: documents.map((d) => d._id),
        declarationAccepted,
        notes,
      });
      setBanner({ type: "ok", text: "Membership application submitted to the Secretariat for review." });
      setNotes("");
      setDeclarationAccepted(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to submit membership application." });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loader label="Loading membership standing..." />;
  if (error) return <EmptyState title="Unable to load membership" message={error} />;

  const active = data?.activeMembership;
  const applications = data?.applications || [];
  const hasPendingApp = applications.some((a) =>
    ["submitted", "under_review", "payment_pending"].includes(a.status)
  );

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>My Membership &amp; Applications</h1>
          <p>View your Bar Association ID, membership validity, or apply for a membership category.</p>
        </div>
        <Link to={PATHS.MEMBER_PAYMENTS} className="btn btn-sm btn-outline">
          Go to Payments &rarr;
        </Link>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <div className={styles.twoCol} style={{ marginBottom: 18 }}>
        <section className={styles.panel}>
          <h2>Current Bar Standing</h2>
          {active ? (
            <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
              <div>
                <strong>Membership ID:</strong> {active.membershipIdCode}
              </div>
              <div>
                <strong>Category:</strong> {active.categoryId?.name || "—"}
              </div>
              <div>
                <strong>Status:</strong>{" "}
                <span className={`status-pill status-pill--${getStatusVariant(active.status)}`}>
                  {active.status}
                </span>
              </div>
              <div>
                <strong>Start Date:</strong> {formatDate(active.startDate)}
              </div>
              <div>
                <strong>Validity:</strong>{" "}
                {active.expiryDate ? formatDate(active.expiryDate) : "Lifetime Standing"}
              </div>
            </div>
          ) : (
            <EmptyState
              title="No Active Membership"
              message="Submit an application below and settle the applicable membership fee to activate your Bar ID."
            />
          )}
        </section>

        <section className={styles.panel}>
          <h2>Apply for Membership Category</h2>
          {hasPendingApp ? (
            <div className={styles.bannerOk} style={{ marginBottom: 0 }}>
              You have an active application under review. You can complete fee settlement in the{" "}
              <Link to={PATHS.MEMBER_PAYMENTS} style={{ textDecoration: "underline" }}>
                Payments Portal
              </Link>
              .
            </div>
          ) : (
            <form className={styles.formGrid} onSubmit={handleApply}>
              <div className={styles.labelGroup}>
                <label>Membership Category</label>
                <select
                  className="field"
                  required
                  value={categoryId || categories[0]?._id || ""}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name} — Admission {formatCurrency(cat.admissionFee)}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.labelGroup}>
                <label>Application Notes (Optional)</label>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="Chamber details or Bar Council transfer reference..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  required
                  checked={declarationAccepted}
                  onChange={(e) => setDeclarationAccepted(e.target.checked)}
                />
                I declare that my State Bar Council enrollment is valid and active under the Advocates Act, 1961.
              </label>

              <button type="submit" className="btn btn-primary" disabled={submitting || !categories.length}>
                {submitting ? "Submitting..." : "Submit Membership Application"}
              </button>
            </form>
          )}
        </section>
      </div>

      <section className={styles.panel}>
        <h2>Application History</h2>
        {applications.length === 0 ? (
          <EmptyState title="No applications submitted yet" message="Applications you submit will appear here." />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Application No.</th>
                  <th>Category</th>
                  <th>Submitted On</th>
                  <th>Status</th>
                  <th>Reviewer Remarks</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app._id}>
                    <td><strong>{app.applicationNumber}</strong></td>
                    <td>{app.categoryId?.name || "—"}</td>
                    <td>{formatDate(app.createdAt)}</td>
                    <td>
                      <span className={`status-pill status-pill--${getStatusVariant(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td>{app.reviewRemarks || "Pending review"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default MemberMembership;
