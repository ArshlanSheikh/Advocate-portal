import { resolveMediaUrl, splitCommittee } from "../../../utils/formatters.js";
import styles from "./CommitteeShowcase.module.css";

const CommitteeShowcase = ({ committee, showExecutive = true }) => {
  const { president, officeBearers, executiveMembers } = splitCommittee(committee);

  return (
    <div>
      <div className={styles.layout}>
        {president && (
          <article className={styles.presidentCard}>
            <div className={styles.presMedia}>
              <img
                src={resolveMediaUrl(president.portraitUrl, "/images/president-portrait.jpg")}
                alt={`${president.fullName}, ${president.designation}`}
                loading="lazy"
              />
            </div>
            <div className={styles.presBody}>
              <span className={styles.roleBadge}>{president.designation || "President"}</span>
              <h3>{president.fullName}</h3>
              <p>{president.shortBio}</p>
              {president.tenureLabel && (
                <div className={styles.tenure}>Tenure {president.tenureLabel}</div>
              )}
            </div>
          </article>
        )}

        <div className={styles.bearersGrid}>
          {officeBearers.map((member) => (
            <article key={member._id || member.fullName} className={styles.card}>
              <div className={styles.media}>
                <img
                  src={resolveMediaUrl(member.portraitUrl, "/images/vice-president-portrait.jpg")}
                  alt={`${member.fullName}, ${member.designation}`}
                  loading="lazy"
                />
              </div>
              <div className={styles.cardBody}>
                <span className={styles.role}>{member.designation}</span>
                <h3>{member.fullName}</h3>
                {member.shortBio && <p>{member.shortBio}</p>}
              </div>
            </article>
          ))}
        </div>
      </div>

      {showExecutive && executiveMembers.length > 0 && (
        <>
          <h3 className={styles.execHeading}>Executive Committee Members</h3>
          <div className={styles.execGrid}>
            {executiveMembers.map((exec) => (
              <article key={exec._id || exec.fullName} className={styles.execCard}>
                <img
                  src={resolveMediaUrl(exec.portraitUrl, "/images/exec-1.svg")}
                  alt={exec.fullName}
                  loading="lazy"
                />
                <div>
                  <strong>{exec.fullName}</strong>
                  <span>{exec.shortBio || exec.designation}</span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CommitteeShowcase;
