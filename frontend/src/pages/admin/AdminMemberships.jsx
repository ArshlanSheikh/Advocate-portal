import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { publicService } from "../../services/publicService.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatCurrency } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const EMPTY_FORM = {
  name: "",
  slug: "",
  description: "",
  admissionFee: 1500,
  renewalFee: 1200,
  durationMonths: 12,
  benefitsText: "",
};

const AdminMemberships = () => {
  const { data, loading, error, refetch } = useFetch(
    (signal) => publicService.getMembershipCategories(signal),
    []
  );
  const categories = data?.categories || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
const [deleteId, setDeleteId] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditingId(cat._id);
    setForm({
      name: cat.name || "",
      slug: cat.slug || "",
      description: cat.description || "",
      admissionFee: cat.admissionFee ?? 0,
      renewalFee: cat.renewalFee ?? 0,
      durationMonths: cat.durationMonths === null ? "" : cat.durationMonths,
      benefitsText: Array.isArray(cat.benefits) ? cat.benefits.join("\n") : "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: "", text: "" });
    try {
      const payload = {
        name: form.name,
        slug: form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description: form.description,
        admissionFee: Number(form.admissionFee),
        renewalFee: Number(form.renewalFee),
        durationMonths: form.durationMonths === "" ? null : Number(form.durationMonths),
        benefits: form.benefitsText.split("\n").map((s) => s.trim()).filter(Boolean),
      };
      if (editingId) {
        await adminService.updateCategory(editingId, payload);
        setBanner({ type: "ok", text: "Membership category updated." });
      } else {
        await adminService.createCategory(payload);
        setBanner({ type: "ok", text: "Membership category created." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save category." });
    } finally {
      setSaving(false);
    }
  };



  // const handleDelete = async (id) => {
  //   try {
  //     await adminService.deleteCategory(id);
  //     setBanner({ type: "ok", text: "Category removed." });
  //     refetch();
  //   } catch (err) {
  //     setBanner({ type: "err", text: err.message || "Unable to delete category." });
  //   }
  // };



  const handleDelete = async (id) => {
  try {
    await adminService.deleteCategory(id);

    // Close confirmation popup after deletion
    setDeleteId(null);

    setBanner({
      type: "ok",
      text: "Category removed.",
    });

    refetch();

  } catch (err) {
    setBanner({
      type: "err",
      text: err.message || "Unable to delete category.",
    });
  }
};










  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Membership Categories &amp; Fee Schedule</h1>
          <p>Authoritative fee schedules configured here drive public pricing and server-side checkout amounts.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Add Category
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}



      {/* <section className={styles.panel}> */}

<section className={`${styles.panel} ${styles.membershipPanel}`}>



        <DataTable
          loading={loading}
          error={error}
          rows={categories}
          columns={[
            { key: "name", header: "Category", render: (c) => <strong>{c.name}</strong> },
            { key: "admissionFee", header: "Admission Fee", render: (c) => formatCurrency(c.admissionFee) },
            { key: "renewalFee", header: "Renewal Fee", render: (c) => formatCurrency(c.renewalFee) },
            {
              key: "durationMonths",
              header: "Validity",
              render: (c) => (c.durationMonths ? `${c.durationMonths} Months` : "Lifetime"),
            },
            {
              key: "actions",
              header: "Actions",
              render: (c) => (
                <div className={styles.actionsCell}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(c)}>
                    Edit
                  </button>
                 
{/*                  
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(c._id)}>
                    Delete
                  </button> */}



                  <button
  type="button"
  className="btn btn-sm btn-danger"
  onClick={() => setDeleteId(c._id)}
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
        title={editingId ? "Edit Membership Category" : "Create Membership Category"}
      >
        <form className={styles.formGrid} onSubmit={handleSave}>
          <div className={styles.labelGroup}>
            <label>Category Name</label>
            <input
              className="field"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Admission Fee (INR)</label>
              <input
                className="field"
                type="number"
                required
                value={form.admissionFee}
                onChange={(e) => setForm((p) => ({ ...p, admissionFee: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Annual Renewal Fee (INR)</label>
              <input
                className="field"
                type="number"
                required
                value={form.renewalFee}
                onChange={(e) => setForm((p) => ({ ...p, renewalFee: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Duration in Months (Leave blank for Lifetime)</label>
            <input
              className="field"
              type="number"
              placeholder="12"
              value={form.durationMonths}
              onChange={(e) => setForm((p) => ({ ...p, durationMonths: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Description</label>
            <textarea
              className="field"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Benefits (one per line)</label>
            <textarea
              className="field"
              rows={3}
              value={form.benefitsText}
              onChange={(e) => setForm((p) => ({ ...p, benefitsText: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Category"}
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

          <p style={{
            color: "var(--muted)",
            fontSize: 14,
            lineHeight: 1.7,
            margin: "4px 0 16px"
          }}>
            Are you sure you want to delete this membership category?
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

export default AdminMemberships;
