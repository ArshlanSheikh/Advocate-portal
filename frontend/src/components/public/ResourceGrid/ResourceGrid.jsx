import { Link } from "react-router-dom";
import { OFFICIAL_RESOURCES } from "../../../data/officialResources.js";
import styles from "./ResourceGrid.module.css";

const ResourceIcon = ({ iconKey }) => {
  const props = {
    width: 30,
    height: 30,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.75",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  switch (iconKey) {
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
          <path d="M8 11h6" />
        </svg>
      );
    case "file":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="9" y1="13" x2="15" y2="13" />
          <line x1="9" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case "scales":
      return (
        <svg {...props}>
          <path d="M12 3v18M5 7h14M7 21h10M5 7l-2 5h4L5 7zM19 7l-2 5h4l-2-5z" />
        </svg>
      );
    case "courthouse":
      return (
        <svg {...props}>
          <path d="M3 21h18M4 10h16M5 10l7-5 7 5M6 10v11M10 10v11M14 10v11M18 10v11" />
        </svg>
      );
    case "landmark":
    default:
      return (
        <svg {...props}>
          <path d="M3 21h18M4 10h16M12 3l8 5H4l8-5zM7 10v8M12 10v8M17 10v8" />
        </svg>
      );
  }
};

const ResourceGrid = ({ resources = OFFICIAL_RESOURCES }) => (
  <div className={styles.grid}>
    {resources.map((res) => {
      const content = (
        <>
          <span className={styles.iconWrap}>
            <ResourceIcon iconKey={res.iconKey} />
          </span>
          <h3 className={styles.title}>{res.title}</h3>
        </>
      );

      if (res.isExternal) {
        return (
          <a
            key={res.id || res.title}
            href={res.url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.card}
          >
            {content}
          </a>
        );
      }

      return (
        <Link key={res.id || res.title} to={res.url} className={styles.card}>
          {content}
        </Link>
      );
    })}
  </div>
);

export default ResourceGrid;
