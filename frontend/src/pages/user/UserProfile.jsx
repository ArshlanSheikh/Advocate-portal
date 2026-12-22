import { useEffect, useState } from "react";
import { ROLES, ROLE_LABELS } from "../../constants/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useFetch } from "../../hooks/useFetch.js";
import { userService } from "../../services/userService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { getStatusVariant, resolveMediaUrl } from "../../utils/formatters.js";
import styles from "./UserPages.module.css";

const PRACTICE_OPTIONS = ["Constitutional", "Civil", "Criminal", "Corporate", "Taxation", "Family", "Arbitration"];
const DESIGNATION_OPTIONS = ["Advocate", "Senior Advocate", "Clerk", "Typist", "Stamp Vendor", "Other"];

const UserProfile = () => {
  const { user, setUser } = useAuth();
  const isAdvocate = !user?.role || user.role === ROLES.ADVOCATE;
  const { data, loading, error, refetch } = useFetch((signal) => userService.getProfile(signal), []);

  const [form, setForm] = useState({
    fullName: "",
    mobile: "",
    professionalDesignation: "Advocate",
    enrollmentNumber: "",
    enrollmentYear: "",
    stateBarCouncil: "",
    courtAffiliation: "District Court",
    chamberAddress: "",
    experienceYears: 0,
    practiceAreas: [],
    bio: "",
    address: { line1: "", city: "", state: "", postalCode: "" },
    publicVisibility: { showInDirectory: false, showEmail: false, showPhone: false, showChamber: true },
  });
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [banner, setBanner] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!data) return;
    const u = data.user || {};
    const p = data.profile || {};
    setForm({
      fullName: p.fullName || u.fullName || "",
      mobile: u.mobile || "",
      professionalDesignation: p.professionalDesignation || "Advocate",
      enrollmentNumber: p.enrollmentNumber || "",
      enrollmentYear: p.enrollmentYear || "",
      stateBarCouncil: p.stateBarCouncil || "State Bar Council",
      courtAffiliation: p.courtAffiliation || "District Court",
      chamberAddress: p.chamberAddress || "",
      experienceYears: p.experienceYears || 0,
      practiceAreas: Array.isArray(p.practiceAreas) ? p.practiceAreas : [],
      bio: p.bio || "",
      address: {
        line1: p.address?.line1 || "",
        city: p.address?.city || "",
        state: p.address?.state || "",
        postalCode: p.address?.postalCode || "",
      },
      publicVisibility: {
        showInDirectory: Boolean(p.publicVisibility?.showInDirectory),
        showEmail: Boolean(p.publicVisibility?.showEmail),
        showPhone: Boolean(p.publicVisibility?.showPhone),
        showChamber: p.publicVisibility?.showChamber !== false,
      },
    });
  }, [data]);

  const togglePracticeArea = (area) => {
    setForm((prev) => ({
      ...prev,
      practiceAreas: prev.practiceAreas.includes(area)
        ? prev.practiceAreas.filter((a) => a !== area)
        : [...prev.practiceAreas, area],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner({ type: "", text: "" });
    try {
      const updated = await userService.updateProfile(form);
      if (updated?.profile?.fullName) {
        setUser((prev) => (prev ? { ...prev, fullName: updated.profile.fullName } : prev));
      }
      setBanner({ type: "ok", text: "User profile updated successfully." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to update profile." });
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setBanner({ type: "", text: "" });
    try {
      const fd = new FormData();
      fd.append("photo", file);
      await userService.uploadPhoto(fd);
      setBanner({ type: "ok", text: "Profile photograph updated." });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Unable to upload photograph." });
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  if (loading) return <Loader label="Loading your profile..." />;
  if (error) return <EmptyState title="Profile unavailable" message={error} />;

  const profile = data?.profile;

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>My User Profile ({ROLE_LABELS[user?.role] || "User"})</h1>
          <p>Maintain accurate credentials and control what appears in the Public User Directory.</p>
        </div>
        <span className={`status-pill status-pill--${getStatusVariant(profile?.verificationStatus)}`}>
          Verification: {profile?.verificationStatus || "incomplete"}
        </span>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      <div className={styles.panel} style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
          <img
            src={resolveMediaUrl(profile?.profilePhotoUrl, "/images/exec-1.svg")}
            alt={form.fullName || "Advocate"}
            style={{ width: 82, height: 82, borderRadius: 12, objectFit: "cover", border: "1px solid var(--line)" }}
          />
          <div>
            <h2 style={{ marginBottom: 6 }}>Profile Portrait</h2>
            <label className="btn btn-sm btn-outline" style={{ cursor: "pointer" }}>
              {uploadingPhoto ? "Uploading..." : "Upload Portrait Photo (JPG/PNG)"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                hidden
              />
            </label>
          </div>
        </div>
      </div>

      <form className={styles.panel} onSubmit={handleSave}>
        <h2>Professional &amp; Personal Details</h2>
        <div className={styles.formGrid}>
          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Full Name</label>
              <input
                className="field"
                required
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Mobile Number</label>
              <input
                className="field"
                value={form.mobile}
                onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Professional Designation</label>
              <select
                className="field"
                value={form.professionalDesignation}
                onChange={(e) => setForm((p) => ({ ...p, professionalDesignation: e.target.value }))}
              >
                {DESIGNATION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div className={styles.labelGroup}>
              <label>Bar Enrollment Number {isAdvocate ? "*" : ""}</label>
              <input
                className="field"
                required={isAdvocate}
                placeholder="e.g. MP/2049/2018"
                value={form.enrollmentNumber}
                onChange={(e) => setForm((p) => ({ ...p, enrollmentNumber: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>State Bar Council {isAdvocate ? "*" : ""}</label>
              <input
                className="field"
                required={isAdvocate}
                value={form.stateBarCouncil}
                onChange={(e) => setForm((p) => ({ ...p, stateBarCouncil: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Enrollment Year &amp; Experience (Years)</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input
                  className="field"
                  type="number"
                  placeholder="Year"
                  value={form.enrollmentYear}
                  onChange={(e) => setForm((p) => ({ ...p, enrollmentYear: e.target.value }))}
                />
                <input
                  className="field"
                  type="number"
                  min="0"
                  placeholder="Years"
                  value={form.experienceYears}
                  onChange={(e) => setForm((p) => ({ ...p, experienceYears: Number(e.target.value) }))}
                />
              </div>
            </div>
          </div>

          <div className={styles.rowTwo}>
            <div className={styles.labelGroup}>
              <label>Court Affiliation</label>
              <input
                className="field"
                value={form.courtAffiliation}
                onChange={(e) => setForm((p) => ({ ...p, courtAffiliation: e.target.value }))}
              />
            </div>
            <div className={styles.labelGroup}>
              <label>Chamber / Office Address</label>
              <input
                className="field"
                value={form.chamberAddress}
                onChange={(e) => setForm((p) => ({ ...p, chamberAddress: e.target.value }))}
              />
            </div>
          </div>

          <div className={styles.labelGroup}>
            <label>Practice Areas</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {PRACTICE_OPTIONS.map((area) => (
                <button
                  key={area}
                  type="button"
                  className={`btn btn-sm ${form.practiceAreas.includes(area) ? "btn-primary" : "btn-outline"}`}
                  onClick={() => togglePracticeArea(area)}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.labelGroup}>
            <label>Short Professional Bio</label>
            <textarea
              className="field"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
            />
          </div>

          <h2 style={{ marginTop: 10 }}>Residential Correspondence</h2>
          <div className={styles.rowTwo}>
            <input
              className="field"
              placeholder="Address Line 1"
              value={form.address.line1}
              onChange={(e) =>
                setForm((p) => ({ ...p, address: { ...p.address, line1: e.target.value } }))
              }
            />
            <input
              className="field"
              placeholder="City"
              value={form.address.city}
              onChange={(e) =>
                setForm((p) => ({ ...p, address: { ...p.address, city: e.target.value } }))
              }
            />
          </div>
          <div className={styles.rowTwo}>
            <input
              className="field"
              placeholder="State"
              value={form.address.state}
              onChange={(e) =>
                setForm((p) => ({ ...p, address: { ...p.address, state: e.target.value } }))
              }
            />
            <input
              className="field"
              placeholder="Postal Code"
              value={form.address.postalCode}
              onChange={(e) =>
                setForm((p) => ({ ...p, address: { ...p.address, postalCode: e.target.value } }))
              }
            />
          </div>

          <h2 style={{ marginTop: 10 }}>Public Directory Privacy Settings</h2>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={form.publicVisibility.showInDirectory}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  publicVisibility: { ...p.publicVisibility, showInDirectory: e.target.checked },
                }))
              }
            />
            List my verified profile in the Public User Directory
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={form.publicVisibility.showChamber}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  publicVisibility: { ...p.publicVisibility, showChamber: e.target.checked },
                }))
              }
            />
            Show chamber address on public profile
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={form.publicVisibility.showEmail}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  publicVisibility: { ...p.publicVisibility, showEmail: e.target.checked },
                }))
              }
            />
            Allow public visitors to see my email address
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={form.publicVisibility.showPhone}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  publicVisibility: { ...p.publicVisibility, showPhone: e.target.checked },
                }))
              }
            />
            Allow public visitors to see my mobile number
          </label>

          <div style={{ marginTop: 6 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving Changes..." : "Save Profile & Privacy Preferences"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default UserProfile;
