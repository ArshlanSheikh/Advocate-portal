import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { ROLE_LABELS } from "../../../constants/roles.js";
import { resolveMediaUrl } from "../../../utils/formatters.js";
import styles from "./UserDirectoryGrid.module.css";

const UserDirectoryGrid = ({ users = [] }) => (
  <div className={styles.grid}>
    {users.map((entry) => {
      const id = entry.id || entry._id;
      const canRoute = id && !String(id).startsWith("m");
      const roleLabel = ROLE_LABELS[entry.role] || entry.professionalDesignation || "User";
      return (
        <article key={id || entry.enrollmentNumber || entry.fullName} className={styles.card}>
          <img
            src={resolveMediaUrl(entry.profilePhotoUrl, "/images/exec-1.svg")}
            alt={entry.fullName}
            className={styles.avatar}
            loading="lazy"
          />
          <div style={{ minWidth: 0 }}>
            <h3 className={styles.name}>{entry.fullName}</h3>
            <div className={styles.meta}>
              <span>{entry.enrollmentNumber || entry.professionalDesignation || roleLabel}</span>
              {entry.chamberAddress && <span>• {entry.chamberAddress}</span>}
            </div>
            <div className={styles.tags}>
              <span className={styles.tag}>{roleLabel}</span>
              {Array.isArray(entry.practiceAreas) &&
                entry.practiceAreas.slice(0, 2).map((area) => (
                  <span key={area} className={styles.tag}>
                    {area}
                  </span>
                ))}
            </div>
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

export default UserDirectoryGrid;
