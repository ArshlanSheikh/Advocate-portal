import { useState } from "react";
import { useFetch } from "../../../hooks/useFetch.js";
import { publicService } from "../../../services/publicService.js";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { formatDate } from "../../../utils/formatters.js";
import styles from "../PublicPages.module.css";

const Events = () => {
  const [timeline, setTimeline] = useState("upcoming");
  const { data, loading, error } = useFetch(
    (signal) => publicService.getEvents({ status: timeline || undefined }, signal),
    [timeline]
  );

  const items = data?.events || data?.items || (Array.isArray(data) ? data : []);

  return (
    <div>
      <section className={styles.heroBanner}>
        <div className="wrap">
          <span className="kicker">Seminars, Meetings &amp; Legal Aid</span>
          <h1>Events &amp; Bar Activities</h1>
          <p>Upcoming General Body assemblies, continuing legal education clinics, and past association highlights.</p>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className={styles.controlsRow}>
            <div className={styles.filterGroup}>
              <button
                type="button"
                className={`btn btn-sm ${timeline === "upcoming" ? "btn-primary" : "btn-outline"}`}
                onClick={() => setTimeline("upcoming")}
              >
                Upcoming Events
              </button>
              <button
                type="button"
                className={`btn btn-sm ${timeline === "past" ? "btn-primary" : "btn-outline"}`}
                onClick={() => setTimeline("past")}
              >
                Past Events
              </button>
              <button
                type="button"
                className={`btn btn-sm ${timeline === "" ? "btn-primary" : "btn-outline"}`}
                onClick={() => setTimeline("")}
              >
                All Events
              </button>
            </div>
          </div>

          {loading ? (
            <Loader label="Loading events..." />
          ) : error ? (
            <EmptyState title="Unable to load events" message={error} />
          ) : items.length === 0 ? (
            <EmptyState title="No events scheduled" message="Switch between Upcoming and Past events to explore the archive." />
          ) : (
            <div className={styles.gridThree}>
              {items.map((ev) => (
                <article key={ev._id || ev.title} className="card">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
                    <span className="status-pill status-pill--neutral">{ev.category || "Event"}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)" }}>
                      {formatDate(ev.eventDate)}
                    </span>
                  </div>
                  <h3 style={{ margin: "4px 0 6px", fontFamily: "var(--font-serif)", color: "var(--navy)" }}>
                    {ev.title}
                  </h3>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--green)", marginBottom: 8 }}>
                    {ev.venue} {ev.timeLabel ? `• ${ev.timeLabel}` : ""}
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>{ev.description}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Events;
