import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { resolveMediaUrl } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const EMPTY_MEMBER = {
  fullName: "",
  designation: "Executive Member",
  tenureLabel: "2026-2028",
  shortBio: "",
  displayOrder: 1,
  isCurrentTenure: true,
  isActive: true,
};

const AdminCommittee = () => {
  const { data, loading, error, refetch } = useFetch((signal) => adminService.getAllCommittee(signal), []);
  const members = data?.members || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
const [deleteId, setDeleteId] = useState(null);


  const [form, setForm] = useState(EMPTY_MEMBER);
  const [portraitFile, setPortraitFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_MEMBER);
    setPortraitFile(null);
    setModalOpen(true);
  };

  const openEdit = (m) => {
    setEditingId(m._id);
    setForm({
      fullName: m.fullName || "",
      designation: m.designation || "Executive Member",
      tenureLabel: m.tenureLabel || "2026-2028",
      shortBio: m.shortBio || "",
      displayOrder: m.displayOrder || 1,
      isCurrentTenure: m.isCurrentTenure !== false,
      isActive: m.isActive !== false,
    });
    setPortraitFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (portraitFile) fd.append("portrait", portraitFile);

      if (editingId) {
        await adminService.updateCommitteeMember(editingId, fd, true);
        setBanner({ type: "ok", text: "Committee member updated." });
      } else {
        await adminService.createCommitteeMember(fd, true);
        setBanner({ type: "ok", text: "Committee member added." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save committee member." });
    } finally {
      setSaving(false);
    }
  };






  // const handleDelete = async (id) => {
  //   await adminService.deleteCommitteeMember(id);
  //   refetch();
  // };

const handleDelete = async (id) => {
  try {
    await adminService.deleteCommitteeMember(id);

    // Close confirmation popup
    setDeleteId(null);

    setBanner({
      type: "ok",
      text: "Committee member deleted successfully.",
    });

    refetch();
  } catch (err) {
    setBanner({
      type: "err",
      text: err.message || "Unable to delete committee member.",
    });
  }
};









  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Governing Committee Roster</h1>
          <p>Manage President, Vice President, Secretary, Treasurer, and Executive Members across tenures.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Add Office Bearer
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {/* <section className={styles.panel}> */}

<section className={`${styles.panel} ${styles.committeePanel}`}>




        <DataTable
          loading={loading}
          error={error}
          rows={members}
          columns={[
            {
              key: "fullName",
              header: "Office Bearer",
              render: (m) => (




                // <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                //   <img
                //     src={resolveMediaUrl(m.portraitUrl, "/images/exec-1.svg")}
                //     alt={m.fullName}
                //     style={{ width: 38, height: 38, borderRadius: 6, objectFit: "cover" }}
                //   />
                //   <div>
                //     <strong>{m.fullName}</strong>
                //     <div style={{ fontSize: 12, color: "var(--muted)" }}>{m.shortBio}</div>
                //   </div>
                // </div>

<div className={styles.memberIdentity}>
  <img
    src={resolveMediaUrl(m.portraitUrl, "/images/exec-1.svg")}
    alt={m.fullName}
    className={styles.memberPhoto}
  />

  <div className={styles.memberInfo}>
    <strong>{m.fullName}</strong>
    <span>{m.shortBio}</span>
  </div>
</div>


              ),
            },
            { key: "designation", header: "Designation" },
            { key: "tenureLabel", header: "Tenure" },
            {
              key: "isCurrentTenure",
              header: "Term",
              render: (m) => (
                <span className={`status-pill ${m.isCurrentTenure ? "status-pill--success" : "status-pill--neutral"}`}>
                  {m.isCurrentTenure ? "Current" : "Past"}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              render: (m) => (
                <div className={styles.actionsCell}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(m)}>
                    Edit
                  </button>


                  {/* <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(m._id)}>
                    Delete
                  </button> */}

<button
  type="button"
  className="btn btn-sm btn-danger"
  onClick={() => setDeleteId(m._id)}
>
  Delete
</button>







                </div>
              ),
            },
          ]}
        />
      </section>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Committee Member" : "Add Office Bearer"}
      >
        <form className={styles.formGrid} onSubmit={handleSave}>
          <div className={styles.labelGroup}>
            <label>Full Name</label>
            <input
              className="field"
              required
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
            />
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Designation</label>
              <select
                className="field"
                value={form.designation}
                onChange={(e) => setForm((p) => ({ ...p, designation: e.target.value }))}
              >
                <option value="President">President</option>
                <option value="Vice President">Vice President</option>
                <option value="Secretary">Secretary</option>
                <option value="Joint Secretary">Joint Secretary</option>
                <option value="Treasurer">Treasurer</option>
                <option value="Executive Member">Executive Member</option>
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Tenure Label</label>
              <input
                className="field"
                value={form.tenureLabel}
                onChange={(e) => setForm((p) => ({ ...p, tenureLabel: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Short Description / Portfolio</label>
            <input
              className="field"
              value={form.shortBio}
              onChange={(e) => setForm((p) => ({ ...p, shortBio: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Portrait Photograph</label>
            <input
              className="field"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setPortraitFile(e.target.files?.[0] || null)}
            />
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={form.isCurrentTenure}
              onChange={(e) => setForm((p) => ({ ...p, isCurrentTenure: e.target.checked }))}
            />
            Current Active Tenure
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Member"}
          </button>
        </form>
      </Modal>


{/* Delete Confirmation Modal */}
<Modal
  isOpen={deleteId !== null}
  onClose={() => setDeleteId(null)}
  title="Confirm Deletion"
>
  <div className={styles.formGrid}>

    <p
      style={{
        color: "var(--muted)",
        fontSize: 14,
        lineHeight: 1.7,
        margin: "4px 0 16px",
      }}
    >
      Are you sure you want to delete this committee member?
      This action cannot be undone.
    </p>

    <div className={styles.actionsCell}>
      <button
        type="button"
        className="btn btn-sm btn-outline"
        onClick={() => setDeleteId(null)}
      >
        No, Cancel
      </button>

      <button
        type="button"
        className="btn btn-sm btn-danger"
        onClick={() => handleDelete(deleteId)}
      >
        Yes, Delete
      </button>
    </div>

  </div>
</Modal>


    </div>
  );
};

export default AdminCommittee;
