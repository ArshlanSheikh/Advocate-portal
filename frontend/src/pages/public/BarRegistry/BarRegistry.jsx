import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import styles from "../PublicPages.module.css";

const REGISTRY_CONFIG = {
  clerks: {
    kicker: "Bar Association Registry",
    title: "Registered Advocate Clerks",
    subtitle:
      "Authorized registered munshis and court clerks accredited to assist enrolled advocates across District Court filing counters and copying sections.",
    heading: "Clerk Accreditation & ID Card Norms",
    points: [
      "Clerks must be sponsored by a verified practicing member of the District Bar Association.",
      "Annual renewal and Bar Complex photo identity pass are issued through the Secretariat Desk.",
      "Compliance with court precinct dress code and filing room protocols is mandatory during court hours.",
    ],
    ctaLabel: "Contact Secretariat for Clerk Registration",
  },
  interns: {
    kicker: "Legal Training & Mentorship",
    title: "Law Interns & Junior Attachment",
    subtitle:
      "Guidelines and library access passes for final-year LL.B. interns attached to Bar Association chambers and senior counsel.",
    heading: "Chamber Internship & Library Privileges",
    points: [
      "Registered interns may obtain temporary Central Bar Library reading room passes countersigned by their mentor advocate.",
      "Quarterly Continuing Legal Education (CLE) and courtcraft orientation sessions are open to attached interns.",
      "Internship endorsement certificates require active chamber attendance verification from the sponsoring member.",
    ],
    ctaLabel: "Apply via Secretariat Desk",
  },
};

const BarRegistry = ({ section = "clerks" }) => {
  const cfg = REGISTRY_CONFIG[section] || REGISTRY_CONFIG.clerks;

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">{cfg.kicker}</span>
          <h1>{cfg.title}</h1>
          <p>{cfg.subtitle}</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.gridTwo} style={{ gap: 22, alignItems: "start" }}>
            <article className="card">
              <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
                {cfg.heading}
              </h2>
              <ul className={styles.benefitList}>
                {cfg.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
                <Link to={PATHS.CONTACT} className="btn btn-primary btn-sm">
                  {cfg.ctaLabel} &rarr;
                </Link>
                <Link to={PATHS.DIRECTORY} className="btn btn-outline btn-sm">
                  Browse Advocate Directory
                </Link>
              </div>
            </article>

            <aside className="card" style={{ background: "var(--cream)" }}>
              <span className="kicker">Quick Bar Navigation</span>
              <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "6px 0 10px" }}>
                Bar Association Directory &amp; Leadership
              </h3>
              <div style={{ display: "grid", gap: 8 }}>
                <Link to={PATHS.DIRECTORY} className="btn btn-sm btn-outline">
                  Advocates Roll
                </Link>
                <Link to={PATHS.COMMITTEE} className="btn btn-sm btn-outline">
                  Governing Committee
                </Link>
                <Link to={PATHS.CLERKS} className="btn btn-sm btn-outline">
                  Registered Clerks
                </Link>
                <Link to={PATHS.INTERNS} className="btn btn-sm btn-outline">
                  Law Interns Program
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
};

export default BarRegistry;
