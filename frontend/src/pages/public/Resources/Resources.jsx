import { OFFICIAL_RESOURCES } from "../../../data/officialResources.js";
import ResourceGrid from "../../../components/public/ResourceGrid/ResourceGrid.jsx";
import styles from "../PublicPages.module.css";

const Resources = () => (
  <div>
    <section className={styles.heroBanner}>
      <div className="wrap">
        <span className="kicker">Judicial Portals &amp; Legal Databases</span>
        <h1>Official Member Resources</h1>
        <p>
          Curated external gateways for the Supreme Court, High Courts, District Judiciary,
          e-Courts Services, Bar Council of India, and statutory legal databases.
        </p>
      </div>
    </section>

    <section className="section">
      <div className="wrap">
        <ResourceGrid resources={OFFICIAL_RESOURCES} />
      </div>
    </section>
  </div>
);

export default Resources;
