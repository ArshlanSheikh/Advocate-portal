import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { memberService } from "../../services/memberService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./MemberPages.module.css";

const DOC_TYPES = [
  { value: "enrollment_certificate", label: "State Bar Council Enrollment Certificate (Sanad)" },
  { value: "cop_certificate", label: "Certificate of Practice (COP)" },
  { value: "identity_proof", label: "Government Photo Identity Proof" },
  { value: "other", label: "Supporting Practice Document" },
];

const MemberDocuments = () => {
  const { data, loading, error, refetch } = useFetch((signal) => memberService.getDocuments(signal), []);
  const [documentType, setDocumentType] = useState("enrollment_certificate");
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setBanner({ type: "", text: "" });
    try {
      const fd = new FormData();
      fd.append("documentType", documentType);
      fd.append("file", file);
      await memberService.uploadDocument(fd);
      setBanner({ type: "ok", text: "Document uploaded privately for Secretariat verification." });
      setFile(null);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Document upload failed." });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (docId) => {
    try {
      await memberService.deleteDocument(docId);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to remove document." });
    }
  };

  if (loading) return <Loader label="Loading member documents..." />;
  if (error) return <EmptyState title="Unable to load documents" message={error} />;

  const docs = data?.documents || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>My Verification Documents</h1>
          <p>Documents are stored privately outside the public web root and accessible only to you and Secretariat verifiers.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel} style={{ marginBottom: 18 }}>
        <h2>Upload Supporting Document (PDF / JPG / PNG, max 5MB)</h2>
        <form className={styles.formGrid} onSubmit={handleUpload}>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Document Type</label>
              <select
                className="field"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Select File</label>
              <input
                className="field"
                type="file"
                required
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary" disabled={uploading || !file}>
              {uploading ? "Uploading Privately..." : "Upload Document"}
            </button>
          </div>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>Uploaded Files</h2>
        {docs.length === 0 ? (
          <EmptyState title="No documents uploaded" message="Upload your Sanad or COP to expedite verification." />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Type</th>
                  <th>Uploaded</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc._id}>
                    <td><strong>{doc.originalName}</strong></td>
                    <td>{doc.documentType}</td>
                    <td>{formatDate(doc.createdAt)}</td>
                    <td>
                      <span className={`status-pill status-pill--${getStatusVariant(doc.verificationStatus)}`}>
                        {doc.verificationStatus}
                      </span>
                    </td>
                    <td style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => memberService.openDocumentDownload(doc._id, doc.originalName)}
                      >
                        Download
                      </button>
                      {doc.verificationStatus !== "verified" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(doc._id)}
                        >
                          Remove
                        </button>
                      )}
                    </td>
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

export default MemberDocuments;
