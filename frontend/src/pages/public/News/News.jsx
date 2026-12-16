import { Link } from "react-router-dom";
import { PATHS } from "../../../constants/paths.js";
import { STATIC_NOTICES } from "../../../data/staticNotices.js";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import { FALLBACK_HOMEPAGE } from "../../../data/fallbackData.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import { formatDate } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const News = () => {
  const { data: eventData, loading: eventsLoading } = useFetch(
    (signal) => publicService.getEvents({ status: "upcoming" }, signal),
    []
  );

  const upcomingEvents = eventData?.events?.length
    ? eventData.events
    : FALLBACK_HOMEPAGE.upcomingEvents;

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Legal Updates &amp; Bar Journal</span>
          <h1>Bar News &amp; Announcements</h1>
          <p>
            Association updates, procedural advisories, CLE seminars, and upcoming court complex calendar.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          {eventsLoading ? (
            <Loader label="Loading Bar news..." />
          ) : (
            <div className={styles.gridTwo} style={{ gap: 24, alignItems: "start" }}>
              <div style={{ display: "grid", gap: 14 }}>
                <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: 0 }}>
                  Recent Notices &amp; Bulletins
                </h2>
                {STATIC_NOTICES.map((item) => (
                  <article key={item.id} className="card">
                    <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600, marginBottom: 4 }}>
                      {item.dateLabel} &bull; {item.categoryLabel}
                    </div>
                    <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 6px", fontSize: 16 }}>
                      {item.title}
                    </h3>
                    <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "var(--muted)" }}>
                      {item.summary}
                    </p>
                    <Link to={PATHS.NOTICES} className="btn btn-sm btn-outline">
                      Read More &rarr;
                    </Link>
                  </article>
                ))}
              </div>

              <div style={{ display: "grid", gap: 14 }}>
                <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: 0 }}>
                  Upcoming Bar Schedule
                </h2>
                {upcomingEvents.map((ev) => (
                  <article key={ev._id || ev.title} className="card">
                    <div style={{ fontSize: 12, fontWeight: 700, color: "var(--green)", marginBottom: 4 }}>
                      {formatDate(ev.eventDate)} &bull; {ev.venue}
                    </div>
                    <h3 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: "0 0 6px", fontSize: 16 }}>
                      {ev.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
                      {ev.description}
                    </p>
                  </article>
                ))}
                <div>
                  <Link to={PATHS.EVENTS} className="btn btn-primary btn-sm">
                    View Full Calendar &rarr;
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default News;
