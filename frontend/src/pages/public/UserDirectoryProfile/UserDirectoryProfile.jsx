import { Link, useParams } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ROLE_LABELS } from "../../../constants/roles.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const UserDirectoryProfile = () => {
  const { id } = useParams();
  const { data, loading, error } = useFetch(
    (signal) => publicService.getUserById(id, signal),
    [id]
  );
  const directoryUser = data?.user || data;
  const roleLabel = ROLE_LABELS[directoryUser?.role] || directoryUser?.professionalDesignation || "User";

  return (
    <section className="section">
      <div className="wrap">
        <div className={styles.detailWrap}>
          <Link to={PATHS.DIRECTORY} className={styles.backLink}>
            &larr; Back to User Directory
          </Link>

          {loading ? (
            <Loader label="Loading user profile..." />
          ) : error || !directoryUser ? (
            <EmptyState
              title="User profile unavailable"
              message={error || "This directory profile is private or not verified."}
            />
          ) : (
            <article className="card">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center" }}>
                <img
                  src={resolveMediaUrl(directoryUser.profilePhotoUrl, "/images/exec-1.svg")}
                  alt={directoryUser.fullName}
                  style={{ width: 96, height: 96, borderRadius: 12, objectFit: "cover", border: "1px solid var(--line)" }}
                />
                <div>
                  <span className="kicker">{directoryUser.professionalDesignation || roleLabel}</span>
                  <h1 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "4px 0" }}>
                    {directoryUser.fullName}
                  </h1>
                  <div style={{ fontSize: 13.5, color: "var(--muted)" }}>
                    Role: <strong>{roleLabel}</strong>
                    {directoryUser.enrollmentNumber && (
                      <> &bull; Enrollment No: <strong>{directoryUser.enrollmentNumber}</strong></>
                    )}
                    {directoryUser.membershipIdCode && (
                      <> &bull; Bar ID: <strong>{directoryUser.membershipIdCode}</strong></>
                    )}
                  </div>
                </div>
              </div>

              {directoryUser.bio && <p style={{ marginTop: 18 }}>{directoryUser.bio}</p>}

              <div className={styles.gridTwo} style={{ marginTop: 18 }}>
                <div style={{ background: "var(--cream)", padding: 14, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, textTransform: "uppercase", color: "var(--muted)", fontWeight: 700 }}>
                    Registration &amp; Affiliation
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5 }}>
                    {directoryUser.stateBarCouncil && (
                      <>
                        Bar Council: <strong>{directoryUser.stateBarCouncil}</strong>
                        <br />
                      </>
                    )}
                    Court Affiliation: <strong>{directoryUser.courtAffiliation || "District Court"}</strong>
                    <br />
                    Experience: <strong>{directoryUser.experienceYears || 0} Years</strong>
                  </p>
                </div>

                <div style={{ background: "var(--cream)", padding: 14, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, textTransform: "uppercase", color: "var(--muted)", fontWeight: 700 }}>
                    Chamber / Location &amp; Public Contact
                  </div>
                  <p style={{ margin: "6px 0 0", fontSize: 13.5 }}>
                    Chamber / Stall: <strong>{directoryUser.chamberAddress || "Not shared publicly"}</strong>
                    <br />
                    Email: <strong>{directoryUser.email || "Private"}</strong>
                    <br />
                    Phone: <strong>{directoryUser.phone || "Private"}</strong>
                  </p>
                </div>
              </div>

              {Array.isArray(directoryUser.practiceAreas) && directoryUser.practiceAreas.length > 0 && (
                <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {directoryUser.practiceAreas.map((area) => (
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

export default UserDirectoryProfile;
