import { Link, useParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const AdvocateProfile = () => {
  const { id } = useParams();
  const { data, loading, error } = useFetch(
    (signal) => publicService.getMemberById(id, signal),
    [id]
  );
  const member = data?.member || data;

  return (
    <section className="section">
      <div className="wrap">
        <div className={styles.detailWrap}>
          <Link to={PATHS.DIRECTORY} className={styles.backLink}>
            &larr; Back to Advocate Directory
          </Link>

          {loading ? (
            <Loader label="Loading advocate profile..." />
          ) : error || !member ? (
            <EmptyState
              title="Advocate profile unavailable"
              message={error || "This advocate profile is private or not verified."}
            />
          ) : (
            <article className="card">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center" }}>
                <img
                  src={resolveMediaUrl(member.profilePhotoUrl, "/images/exec-1.svg")}
                  alt={member.fullName}
                  style={{ width: 96, height: 96, borderRadius: 12, objectFit: "cover", border: "1px solid var(--line)" }}
                />
                <div>
                  <span className="kicker">{member.professionalDesignation || "Advocate"}</span>
                  <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "4px 0" }}>
                    {member.fullName}
                  </h1>
                  <div style={{ fontSize: 13.5, color: "var(--muted)" }}>
                    Enrollment No: <strong>{member.enrollmentNumber || "—"}</strong>
                    {member.membershipIdCode && <> &bull; Bar ID: <strong>{member.membershipIdCode}</strong></>}
                  </div>
                </div>
              </div>

              {member.bio && <p style={{ marginTop: 18 }}>{member.bio}</p>}

              <div className={styles.gridTwo} style={{ marginTop: 18 }}>
                <div style={{ background: "var(--cream)", padding: 14, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, textTransform: "uppercase", color: "var(--muted)", fontWeight: 700 }}>
                    Bar Enrollment &amp; Practice
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5 }}>
                    State Bar Council: <strong>{member.stateBarCouncil || "—"}</strong>
                    <br />
                    Court Affiliation: <strong>{member.courtAffiliation || "District Court"}</strong>
                    <br />
                    Experience: <strong>{member.experienceYears || 0} Years</strong>
                  </p>
                </div>

                <div style={{ background: "var(--cream)", padding: 14, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, textTransform: "uppercase", color: "var(--muted)", fontWeight: 700 }}>
                    Chamber &amp; Public Contact
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5 }}>
                    Chamber: <strong>{member.chamberAddress || "Not shared publicly"}</strong>
                    <br />
                    Email: <strong>{member.email || "Private"}</strong>
                    <br />
                    Phone: <strong>{member.phone || "Private"}</strong>
                  </p>
                </div>
              </div>

              {Array.isArray(member.practiceAreas) && member.practiceAreas.length > 0 && (
                <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {member.practiceAreas.map((area) => (
                    <span key={area} className="status-pill status-pill--neutral">
                      {area}
                    </span>
                  ))}
                </div>
              )}
            </article>
          )}
        </div>
      </div>
    </section>
  );
};

export default AdvocateProfile;
