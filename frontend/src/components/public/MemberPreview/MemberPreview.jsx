import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "./MemberPreview.module.css";

const MemberPreview = ({ members = [] }) => (
  <div className={styles.grid}>
    {members.map((member) => {
      const id = member.id || member._id;
      const canRoute = id && !String(id).startsWith("m");
      return (
        <article key={id || member.enrollmentNumber} className={styles.card}>
          <img
            src={resolveMediaUrl(member.profilePhotoUrl, "/images/exec-1.svg")}
            alt={member.fullName}
            className={styles.avatar}
            loading="lazy"
          />
          <div style={{ minWidth: 0 }}>
            <h3 className={styles.name}>{member.fullName}</h3>
            <div className={styles.meta}>
              <span>{member.enrollmentNumber || "Pending"}</span>
              {member.chamberAddress && <span>• {member.chamberAddress}</span>}
            </div>
            {Array.isArray(member.practiceAreas) && member.practiceAreas.length > 0 && (
              <div className={styles.tags}>
                {member.practiceAreas.slice(0, 2).map((area) => (
                  <span key={area} className={styles.tag}>
                    {area}
                  </span>
                ))}
              </div>
            )}
            <div className={styles.linkRow}>
              <Link
                to={canRoute ? `${PATHS.DIRECTORY}/${id}` : PATHS.DIRECTORY}
                className={styles.profileLink}
              >
                View Profile &rarr;
              </Link>
            </div>
          </div>
        </article>
      );
    })}
  </div>
);

export default MemberPreview;
