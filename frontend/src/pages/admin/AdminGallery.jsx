import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { resolveMediaUrl } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const EMPTY_GALLERY = {
  title: "",
  category: "Ceremony",
  caption: "",
  collageSpanHint: "c-2",
  displayOrder: 1,
  isPublished: true,
};

const AdminGallery = () => {
  const { data, loading, error, refetch } = useFetch((signal) => adminService.getAllGallery(signal), []);
  const items = data?.items || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
const [deleteId, setDeleteId] = useState(null);



  const [form, setForm] = useState(EMPTY_GALLERY);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_GALLERY);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingId(item._id);
    setForm({
      title: item.title || "",
      category: item.category || "Ceremony",
      caption: item.caption || "",
      collageSpanHint: item.collageSpanHint || "c-2",
      displayOrder: item.displayOrder || 1,
      isPublished: item.isPublished !== false,
    });
    setImageFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (imageFile) fd.append("image", imageFile);

      if (editingId) {
        await adminService.updateGalleryItem(editingId, fd, true);
        setBanner({ type: "ok", text: "Gallery photograph updated." });
      } else {
        await adminService.createGalleryItem(fd, true);
        setBanner({ type: "ok", text: "Gallery photograph uploaded." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save photograph." });
    } finally {
      setSaving(false);
    }
  };


  // const handleDelete = async (id) => {
  //   await adminService.deleteGalleryItem(id);
  //   refetch();
  // };


const handleDelete = async (id) => {
  try {
    await adminService.deleteGalleryItem(id);

    setBanner({ type: "ok", text: "Gallery photograph deleted." });

    setDeleteId(null); // Close confirmation popup after deletion
    refetch();
  } catch (err) {
    setBanner({
      type: "err",
      text: err.message || "Unable to delete photograph.",
    });
  }
};









  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Gallery &amp; Archive Management</h1>
          <p>Curate collage photographs displayed on the homepage and Gallery page.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Upload Photo
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <section className={styles.panel}>
        <DataTable
          loading={loading}
          error={error}
          rows={items}
          columns={[




            // {
            //   key: "title",
            //   header: "Photograph",
            //   render: (g) => (
            //     <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            //       <img
            //         src={resolveMediaUrl(g.imageUrl, "/images/bar-ceremony.jpg")}
            //         alt={g.title}
            //         style={{ width: 52, height: 38, borderRadius: 6, objectFit: "cover" }}
            //       />
            //       <div>
            //         <strong>{g.title}</strong>
            //         <div style={{ fontSize: 12, color: "var(--muted)" }}>{g.caption}</div>
            //       </div>
            //     </div>
            //   ),
            // },


{
  key: "title",
  header: "Photograph",
  render: (g) => (
    <div className={styles.galleryPhotoCell}>
      <img
        src={resolveMediaUrl(g.imageUrl, "/images/bar-ceremony.jpg")}
        alt={g.title}
        className={styles.galleryThumbnail}
      />

      <div className={styles.galleryPhotoInfo}>
        <strong className={styles.galleryPhotoTitle}>
          {g.title}
        </strong>
{/* 
        <span className={styles.galleryPhotoCaption}>
          {g.caption || "No caption added"}
        </span> */}



        <span className={styles.galleryCategory}>
          {g.category}
        </span>
      </div>
    </div>
  ),
},



            { key: "category", header: "Album" },
            { key: "collageSpanHint", header: "Collage Slot" },
            {
              key: "actions",
              header: "Actions",
              render: (g) => (
                <div className={styles.actionsCell}>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(g)}>
                    Edit
                  </button>



                  {/* <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(g._id)}>
                    Delete
                  </button> */}


<button
  type="button"
  className="btn btn-sm btn-danger"
  onClick={() => setDeleteId(g._id)}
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
        title={editingId ? "Edit Gallery Photo" : "Add Gallery Photo"}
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
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Category</label>
              <select
                className="field"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                <option value="Ceremony">Ceremony</option>
                <option value="Seminar">Seminar</option>
                <option value="Library">Library</option>
                <option value="Outreach">Outreach</option>
                <option value="Infrastructure">Infrastructure</option>
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Caption</label>
              <input
                className="field"
                value={form.caption}
                onChange={(e) => setForm((p) => ({ ...p, caption: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Image File</label>
            <input
              className="field"
              type="file"
              required={!editingId}
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Uploading..." : "Save Photo"}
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
            Are you sure you want to delete this gallery photograph?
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

export default AdminGallery;
