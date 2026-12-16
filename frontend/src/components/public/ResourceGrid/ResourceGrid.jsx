import { Link } from "react-router-dom";
import styles from "./ResourceGrid.module.css";

const ResourceIcon = ({ iconKey }) => {
  const props = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  switch (iconKey) {
    case "scales":
      return <svg {...props}><path d="M12 3v18M5 7h14M7 21h10M5 7l-2 5h4L5 7zM19 7l-2 5h4l-2-5z" /></svg>;
    case "courthouse":
    case "building":
      return <svg {...props}><path d="M3 21h18M5 21V9l7-4 7 4v12M9 21v-6h6v6" /></svg>;
    case "monitor":
      return <svg {...props}><rect x="2" y="4" width="20" height="14" rx="2" /><path d="M8 21h8M12 18v3" /></svg>;
    case "search":
      return <svg {...props}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>;
    case "list":
      return <svg {...props}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>;
    case "shield":
      return <svg {...props}><path d="M12 2l7 4v6c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-4z" /></svg>;
    case "users":
      return <svg {...props}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /></svg>;
    case "book":
      return <svg {...props}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>;
    case "download":
      return <svg {...props}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>;
    default:
      return <svg {...props}><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M9 9h6M9 13h6" /></svg>;
  }
};

const ResourceGrid = ({ resources = [] }) => (
  <div className={styles.grid}>
    {resources.map((res) =>
      res.isExternal !== false && res.url?.startsWith("http") ? (
        <a
          key={res._id}
          href={res.url}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.card}
        >
          <div className={styles.top}>
            <span className={styles.icon}><ResourceIcon iconKey={res.iconKey} /></span>
            <span className={styles.ext}>&#8599;</span>
          </div>
          <h3>{res.title}</h3>
          <p>{res.description}</p>
        </a>
      ) : (
        <Link key={res._id} to={res.url || "/notices"} className={styles.card}>
          <div className={styles.top}>
            <span className={styles.icon}><ResourceIcon iconKey={res.iconKey} /></span>
            <span className={styles.ext}>PDF</span>
          </div>
          <h3>{res.title}</h3>
          <p>{res.description}</p>
        </Link>
      )
    )}
  </div>
);

export default ResourceGrid;
