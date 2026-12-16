import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import ResourceGrid from "../../../components/public/ResourceGrid/ResourceGrid.jsx";
import styles from "../PublicPages.module.css";

const Resources = () => {
  const { data, loading } = useFetch((signal) => publicService.getResources(signal), []);
  const resources =
    Array.isArray(data) && data.length > 0
      ? data
      : data?.items?.length > 0
      ? data.items
      : FALLBACK_HOMEPAGE.resources;

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Judicial Portals &amp; Legal Databases</span>
          <h1>Official Member Resources</h1>
          <p>
            Verified external portals for Supreme Court, High Courts, District Courts, e-Courts
            Services, Bar Council of India, and statutory legal databases.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {loading ? <Loader label="Loading resources..." /> : <ResourceGrid resources={resources} />}
        </div>
      </section>
    </div>
  );
};

export default Resources;
