import { useEffect, useState } from "react";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import styles from "./AdminPages.module.css";

const AdminSettings = () => {
  const { data, loading, refetch } = useFetch((signal) => adminService.getSettings(signal), []);
  const [form, setForm] = useState({
    associationName: "",
    motto: "",
    address: "",
    phone: "",
    email: "",
    officeHours: "",
    establishedYear: 1986,
    marqueeEnabled: true,
  });
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  useEffect(() => {
    const s = data?.settings;
    if (!s) return;
    setForm({
      associationName: s.associationName || "",
      motto: s.motto || "",
      address: s.address || "",
      phone: s.phone || "",
      email: s.email || "",
      officeHours: s.officeHours || "",
      establishedYear: s.establishedYear || 1986,
      marqueeEnabled: s.marqueeEnabled !== false,
    });
  }, [data]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: "", text: "" });
    try {
      await adminService.updateSettings(form);
      setBanner({ type: "ok", text: "Association settings updated and logged." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to update settings." });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader label="Loading site settings..." />;

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Association Settings</h1>
          <p>Super Admin configuration for institutional identity, Secretariat contact details, and homepage marquee.</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <form className={styles.panel} onSubmit={handleSave}>
        <div className={styles.formGrid}>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Association Name</label>
              <input
                className="field"
                required
                value={form.associationName}
                onChange={(e) => setForm((p) => ({ ...p, associationName: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Motto</label>
              <input
                className="field"
                value={form.motto}
                onChange={(e) => setForm((p) => ({ ...p, motto: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Secretariat Phone</label>
              <input
                className="field"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Secretariat Email</label>
              <input
                className="field"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.labelGroup}>
            <label>Official Court Complex Address</label>
            <input
              className="field"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
            />
          </div>

          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Office Hours</label>
              <input
                className="field"
                value={form.officeHours}
                onChange={(e) => setForm((p) => ({ ...p, officeHours: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Established Year</label>
              <input
                className="field"
                type="number"
                value={form.establishedYear}
                onChange={(e) => setForm((p) => ({ ...p, establishedYear: Number(e.target.value) }))}
              />
            </div>
          </div>

          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={form.marqueeEnabled}
              onChange={(e) => setForm((p) => ({ ...p, marqueeEnabled: e.target.checked }))}
            />
            Display Latest Updates Marquee on Homepage
          </label>

          <div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default AdminSettings;
