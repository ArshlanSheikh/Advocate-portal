import { useState } from "react";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import CommitteeShowcase from "../../../components/public/CommitteeShowcase/CommitteeShowcase.jsx";
import styles from "../PublicPages.module.css";

const Committee = () => {
  const [tenure, setTenure] = useState("current");
  const { data, loading } = useFetch((signal) => publicService.getCommittee(tenure, signal), [tenure]);

  const hasApiCommittee = Boolean(data?.president || data?.all?.length);
  const showcaseData = hasApiCommittee
    ? data
    : tenure === "current"
    ? FALLBACK_HOMEPAGE.committee
    : [];

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Elected Bar Council &amp; Executive</span>
          <h1>Governing Committee</h1>
          <p>
            Office bearers and Executive Committee members elected by the General Body to administer
            the District Bar Association.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup}>
              <button
                type="button"
                className={`btn btn-sm ${tenure === "current" ? "btn-primary" : "btn-outline"}`}
                onClick={() => setTenure("current")}
              >
                Current Tenure
              </button>
              <button
                type="button"
                className={`btn btn-sm ${tenure === "previous" ? "btn-primary" : "btn-outline"}`}
                onClick={() => setTenure("previous")}
              >
                Past Office Bearers
              </button>
            </div>
          </div>

          {loading ? (
            <Loader label="Loading committee roster..." />
          ) : (Array.isArray(showcaseData) && showcaseData.length === 0) ? (
            <EmptyState
              title="No past tenure records archived yet"
              message="Historical tenures will appear here once published by the Secretariat."
            />
          ) : (
            <CommitteeShowcase committee={showcaseData} />
          )}
        </div>
      </section>
    </div>
  );
};

export default Committee;
