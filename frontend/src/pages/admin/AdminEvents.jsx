import { useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import Modal from "../../components/common/Modal/Modal.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const EMPTY_EVENT = {
  title: "",
  category: "Seminar",
  eventDate: "",
  timeLabel: "04:00 PM",
  venue: "Main Bar Hall",
  description: "",
  status: "published",
};

const AdminEvents = () => {
  const { data, loading, error, refetch } = useFetch((signal) => adminService.getAllEvents(signal), []);
  const events = data?.events || [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

const [deleteId, setDeleteId] = useState(null);


  const [form, setForm] = useState(EMPTY_EVENT);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_EVENT);
    setModalOpen(true);
  };

  const openEdit = (ev) => {
    setEditingId(ev._id);
    setForm({
      title: ev.title || "",
      category: ev.category || "Seminar",
      eventDate: ev.eventDate ? String(ev.eventDate).slice(0, 10) : "",
      timeLabel: ev.timeLabel || "",
      venue: ev.venue || "",
      description: ev.description || "",
      status: ev.status || "published",
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingId) {
        await adminService.updateEvent(editingId, form);
        setBanner({ type: "ok", text: "Event updated." });
      } else {
        await adminService.createEvent(form);
        setBanner({ type: "ok", text: "Event scheduled." });
      }
      setModalOpen(false);
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to save event." });
    }
  };

  // const handleDelete = async (id) => {
  //   await adminService.deleteEvent(id);
  //   refetch();
  // };

const handleDelete = async (id) => {
  try {
    await adminService.deleteEvent(id);

    setBanner({
      type: "ok",
      text: "Event deleted successfully.",
    });

    setDeleteId(null);
    refetch();
  } catch (err) {
    setBanner({
      type: "err",
      text: err.message || "Unable to delete event.",
    });
  }
};








  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Events &amp; Seminars Calendar</h1>
          <p>Schedule General Body meetings, CLE workshops, and legal aid clinics.</p>
        </div>
        <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
          + Schedule Event
        </button>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

    
      <section className={styles.panel}>




        <DataTable
          loading={loading}
          error={error}
          rows={events}
          
          
          
          


          // columns={[
          // { key: "title", header: "Event", render: (e) => <strong>{e.title}</strong> },
          //   { key: "category", header: "Type" },
          //   { key: "eventDate", header: "Date", render: (e) => formatDate(e.eventDate) },
          //   { key: "venue", header: "Venue" },
          //   {
          //     key: "status",
          //     header: "Status",
          //     render: (e) => (
          //       <span className={`status-pill status-pill--${getStatusVariant(e.status)}`}>
          //         {e.status}
          //       </span>
          //     ),
          //   },
          //   {
          //     key: "actions",
          //     header: "Actions",
          //     render: (e) => (
          //       <div className={styles.actionsCell}>
          //         <button type="button" className="btn btn-sm btn-outline" onClick={() => openEdit(e)}>
          //           Edit
          //         </button>
          //         <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDelete(e._id)}>
          //           Delete
          //         </button>
          //       </div>
          //     ),
          //   },
          // ]}


columns={[
  {
    key: "title",
    header: "Event",
    render: (e) => (
      <div className={styles.eventInfo}>
        <strong className={styles.eventTitle}>{e.title}</strong>
       
      </div>
    ),
  },
  {
    key: "category",
    header: "Type",
    render: (e) => (
      <span className={styles.eventCategory}>
        {e.category}
      </span>
    ),
  },
  {
    key: "eventDate",
    header: "Date",
    render: (e) => (
      <span className={styles.eventDate}>
        {formatDate(e.eventDate)}
      </span>
    ),
  },
  {
    key: "venue",
    header: "Venue",
    render: (e) => (
      <span className={styles.eventVenue}>
        {e.venue || "Venue not specified"}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (e) => (
      <span className={`status-pill status-pill--${getStatusVariant(e.status)}`}>
        {e.status}
      </span>
    ),
  },
  {
    key: "actions",
    header: "Actions",
    render: (e) => (
      <div className={styles.actionsCell}>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={() => openEdit(e)}
        >
          Edit
        </button>



        {/* <button
          type="button"
          className="btn btn-sm btn-danger"
          onClick={() => handleDelete(e._id)}
        >
          Delete
        </button> */}



<button
  type="button"
  className="btn btn-sm btn-danger"
  onClick={() => setDeleteId(e._id)}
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
        title={editingId ? "Edit Event" : "Schedule Bar Event"}
      >
        <form className={styles.formGrid} onSubmit={handleSave}>
          <div className={styles.labelGroup}>
            <label>Event Title</label>
            <input
              className="field"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Event Date</label>
              <input
                className="field"
                type="date"
                required
                value={form.eventDate}
                onChange={(e) => setForm((p) => ({ ...p, eventDate: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Time</label>
              <input
                className="field"
                value={form.timeLabel}
                onChange={(e) => setForm((p) => ({ ...p, timeLabel: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Venue</label>
              <input
                className="field"
                value={form.venue}
                onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Category</label>
              <input
                className="field"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.labelGroup}>
            <label>Description</label>
            <textarea
              className="field"
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Save Event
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
            Are you sure you want to delete this event?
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

export default AdminEvents;
