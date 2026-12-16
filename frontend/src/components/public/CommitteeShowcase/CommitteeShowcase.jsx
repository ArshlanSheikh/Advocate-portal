import { resolveMediaUrl, splitCommittee } from "../../../utils/formatters.js";
import styles from "./CommitteeShowcase.module.css";

const CommitteeShowcase = ({ committee, showExecutive = true }) => {
  const { president, officeBearers, executiveMembers } = splitCommittee(committee);

  return (
    <div>
      {president && (
        <article className={styles.presidentFeature}>
          <img
            src={resolveMediaUrl(president.portraitUrl, "/images/president-portrait.jpg")}
            alt={`${president.fullName}, ${president.designation}`}
            loading="lazy"
          />
          <div>
            <small>
              {president.designation || "President"}
              {president.tenureLabel ? ` \u2022 Term ${president.tenureLabel}` : ""}
            </small>
            <h3>{president.fullName}</h3>
            <p>{president.shortBio}</p>
          </div>
        </article>
      )}

      <div className={styles.peopleGrid}>
        {officeBearers.map((member) => (
          <article key={member._id || member.fullName} className={styles.person}>
            <div className={styles.personPhoto}>
              <img
                src={resolveMediaUrl(member.portraitUrl, "/images/vice-president-portrait.jpg")}
                alt={`${member.fullName}, ${member.designation}`}
                loading="lazy"
              />
            </div>
            <div className={styles.personInfo}>
              <small>{member.designation}</small>
              <h3>{member.fullName}</h3>
              {member.shortBio && <p>{member.shortBio}</p>}
            </div>
          </article>
        ))}
      </div>

      {showExecutive && executiveMembers.length > 0 && (
        <>
          <h3 className={styles.execHeading}>Executive Committee Members</h3>
          <div className={styles.peopleGrid}>
            {executiveMembers.map((exec) => (
              <article key={exec._id || exec.fullName} className={styles.person}>
                <div className={styles.personPhoto}>
                  <img
                    src={resolveMediaUrl(exec.portraitUrl, "/images/exec-1.svg")}
                    alt={exec.fullName}
                    loading="lazy"
                  />
                </div>
                <div className={styles.personInfo}>
                  <small>{exec.designation || "Executive Member"}</small>
                  <h3>{exec.fullName}</h3>
                  {exec.shortBio && <p>{exec.shortBio}</p>}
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
