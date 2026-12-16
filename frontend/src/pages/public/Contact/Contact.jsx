import { useState } from "react";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import styles from "../PublicPages.module.css";

const Contact = () => {
  const settings = FALLBACK_HOMEPAGE.settings;
  const [form, setForm] = useState({ name: "", email: "", mobile: "", subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState({ type: "", text: "" });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus({ type: "", text: "" });
    try {
      await publicService.submitEnquiry(form);
      setStatus({ type: "success", text: "Enquiry submitted. The Secretariat will respond shortly." });
      setForm({ name: "", email: "", mobile: "", subject: "", message: "" });
    } catch (err) {
      setStatus({ type: "error", text: err.message || "Unable to submit enquiry." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Secretariat &amp; Helpdesk</span>
          <h1>Contact Us</h1>
          <p>Get in touch with the Bar Secretariat regarding membership, chamber records, or library services.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.gridTwo} style={{ gap: 24, alignItems: "start" }}>
            <div className="card" style={{ background: "var(--navy)", color: "#fff" }}>
              <h2 style={{ fontFamily: "var(--font-serif)", color: "#fff", marginTop: 0 }}>
                Secretariat Address &amp; Timings
              </h2>
              <p><strong>Address:</strong><br />{settings.address}</p>
              <p><strong>Telephone:</strong><br />{settings.phone}</p>
              <p><strong>Email:</strong><br />{settings.email}</p>
              <p><strong>Office Hours:</strong><br />{settings.officeHours}</p>
              <div
                style={{
                  marginTop: 18,
                  padding: 16,
                  borderRadius: 10,
                  background: "rgba(255,255,255,0.08)",
                  fontSize: 13,
                }}
              >
                <strong>Court Precinct Location</strong>
                <div style={{ color: "#d5e0ec", marginTop: 4 }}>
                  Located opposite Main Sessions Filing Counter, Chamber Block I, Ground Floor.
                </div>
              </div>
            </div>

            <form className="card" onSubmit={handleSubmit}>
              <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
                Submit an Enquiry
              </h2>
              {status.text && (
                <div
                  style={{
                    marginBottom: 12,
                    padding: "10px 14px",
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    background: status.type === "success" ? "var(--green-soft)" : "var(--urgent-soft)",
                    color: status.type === "success" ? "var(--green)" : "var(--urgent)",
                  }}
                >
                  {status.text}
                </div>
              )}
              <div style={{ display: "grid", gap: 12 }}>
                <input
                  className="field"
                  required
                  placeholder="Full Name"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                />
                <input
                  className="field"
                  type="email"
                  required
                  placeholder="Email Address"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                />
                <input
                  className="field"
                  placeholder="Phone Number (Optional)"
                  value={form.mobile}
                  onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                />
                <input
                  className="field"
                  required
                  placeholder="Subject"
                  value={form.subject}
                  onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                />
                <textarea
                  className="field"
                  rows={5}
                  required
                  placeholder="Message..."
                  value={form.message}
                  onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
                />
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Sending..." : "Send Message"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Contact;
