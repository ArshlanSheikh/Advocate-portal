import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const EMPTY_NOTICE = {
  title: "",
  category: "general",
  summary: "",
  content: "",
  status: "published",
  isPriority: false,
  thumbnailUrl: "/images/notice-doc-thumb.svg",
};

const AdminNotices = () => {
  const { data, loading, error, refetch } = useFetch(
    (signal) => adminService.getAllNotices({ limit: 40 }, signal),
    []
  );
  const notices = data?.items || data?.notices || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_NOTICE);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_NOTICE);
    setAttachmentFile(null);
    setModalOpen(true);
  };

  const openEdit = (n) => {
    setEditingId(n._id);
    setForm({
      title: n.title || "",
      category: n.category || "general",
      summary: n.summary || "",
      content: n.content || "",
      status: n.status || "published",
      isPriority: Boolean(n.isPriority),
      thumbnailUrl: n.thumbnailUrl || "/images/notice-doc-thumb.svg",
    });
    setAttachmentFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: "", text: "" });
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (attachmentFile) fd.append("attachment", attachmentFile);

      if (editingId) {
        await adminService.updateNotice(editingId, fd, true);
        setBanner({ type: "ok", text: "Notice updated successfully." });
      } else {
        await adminService.createNotice(fd, true);
        setBanner({ type: "ok", text: "Notice created successfully." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Failed to save notice." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (notice) => {
    const nextStatus = notice.status === "published" ? "archived" : "published";
    await adminService.updateNoticeStatus(notice._id, nextStatus);
    refetch();
  };

  const handleDelete = async (id) => {
    await adminService.deleteNotice(id);
    setBanner({ type: "ok", text: "Notice deleted." });
    refetch();
  };

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Notice &amp; Circular Management</h1>
          <p>Create, schedule, prioritize, and attach official PDF circulars for public &amp; member view.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Publish Notice
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel}>
        <DataTable
          loading={loading}
          error={error}
          rows={notices}
          columns={[
            {
              key: "title",
              header: "Notice",
              render: (n) => (
                <div>
                  <strong>{n.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{n.summary}</div>
                </div>
              ),
            },
            { key: "category", header: "Category" },
            { key: "publishedAt", header: "Published", render: (n) => formatDate(n.publishedAt) },
            {
              key: "status",
              header: "Status",
              render: (n) => (
                <span className={`status-pill status-pill--${getStatusVariant(n.status)}`}>
                  {n.status}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              render: (n) => (
                <div className={styles.actionsCell}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(n)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => handleToggleStatus(n)}>
                    {n.status === "published" ? "Archive" : "Publish"}
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(n._id)}>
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
        title={editingId ? "Edit Notice" : "Publish Official Notice"}
      >
        <form className={styles.formGrid} onSubmit={handleSave}>
          <div className={styles.labelGroup}>
            <label>Heading</label>
            <input
              className="field"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Category</label>
              <select
                className="field"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                <option value="general">General</option>
                <option value="election">Election</option>
                <option value="holiday">Holiday</option>
                <option value="seminar">Seminar</option>
                <option value="circular">Circular</option>
                <option value="welfare">Welfare</option>
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Publication Status</label>
              <select
                className="field"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Short Summary</label>
            <input
              className="field"
              required
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>Full Circular Text</label>
            <textarea
              className="field"
              rows={4}
              required
              value={form.content}
              onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
            />
          </div>
          <div className={styles.labelGroup}>
            <label>PDF Circular Attachment (Optional)</label>
            <input
              className="field"
              type="file"
              accept="application/pdf"
              onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
            />
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={form.isPriority}
              onChange={(e) => setForm((p) => ({ ...p, isPriority: e.target.checked }))}
            />
            Pin to Homepage Marquee Ticker (Priority Notice)
          </label>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Notice"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default AdminNotices;
