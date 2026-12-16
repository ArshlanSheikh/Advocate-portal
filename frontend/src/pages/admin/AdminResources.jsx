import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import styles from "./AdminPages.module.css";

const EMPTY_RES = {
  title: "",
  description: "",
  url: "https://",
  iconKey: "scales",
  isExternal: true,
  isVisible: true,
  displayOrder: 1,
};

const AdminResources = () => {
  const { data, loading, error, refetch } = useFetch((signal) => adminService.getAllResources(signal), []);
  const resources = data?.resources || data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_RES);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_RES);
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r._id);
    setForm({
      title: r.title || "",
      description: r.description || "",
      url: r.url || "",
      iconKey: r.iconKey || "scales",
      isExternal: r.isExternal !== false,
      isVisible: r.isVisible !== false,
      displayOrder: r.displayOrder || 1,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await adminService.updateResource(editingId, form);
        setBanner({ type: "ok", text: "Resource updated." });
      } else {
        await adminService.createResource(form);
        setBanner({ type: "ok", text: "Resource created." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save resource." });
    }
  };

  const handleDelete = async (id) => {
    await adminService.deleteResource(id);
    refetch();
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Official Resource Directory</h1>
          <p>Configure Supreme Court, High Court, e-Courts, Bar Council, and download links.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Add Resource
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel}>
        <DataTable
          loading={loading}
          error={error}
          rows={resources}
          columns={[
            { key: "title", header: "Resource", render: (r) => <strong>{r.title}</strong> },
            { key: "url", header: "Target URL", render: (r) => <code>{r.url}</code> },
            { key: "iconKey", header: "Icon" },
            { key: "displayOrder", header: "Order" },
            {
              key: "actions",
              header: "Actions",
              render: (r) => (
                <div className={styles.actionsCell}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(r)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(r._id)}>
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
        title={editingId ? "Edit Official Resource" : "Add Official Resource"}
      >
        <form className={styles.formGrid} onSubmit={handleSave}>
          <div className={styles.labelGroup}>
            <label>Title</label>
            <input
              className="field"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>URL</label>
            <input
              className="field"
              required
              value={form.url}
              onChange={(e) => setForm((p) => ({ ...p, url: e.target.value }))}
            />
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Icon Key</label>
              <select
                className="field"
                value={form.iconKey}
                onChange={(e) => setForm((p) => ({ ...p, iconKey: e.target.value }))}
              >
                <option value="scales">Scales</option>
                <option value="courthouse">Courthouse</option>
                <option value="building">District Building</option>
                <option value="monitor">e-Courts Monitor</option>
                <option value="search">Search</option>
                <option value="list">Cause List</option>
                <option value="shield">Bar Council Shield</option>
                <option value="users">Users</option>
                <option value="book">Law Book</option>
                <option value="download">Download</option>
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Display Order</label>
              <input
                className="field"
                type="number"
                value={form.displayOrder}
                onChange={(e) => setForm((p) => ({ ...p, displayOrder: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Short Description</label>
            <input
              className="field"
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Save Resource
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminResources;
