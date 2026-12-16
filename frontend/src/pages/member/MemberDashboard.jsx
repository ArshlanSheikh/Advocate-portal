import { Link } from "react-router-dom";
import { PATHS } from "../../constants/paths.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useFetch } from "../../hooks/useFetch.js";
import { memberService } from "../../services/memberService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import { STATIC_NOTICES } from "../../data/staticNotices.js";
import styles from "./MemberPages.module.css";

const MemberDashboard = () => {
  const { user } = useAuth();
  const { data, loading, error } = useFetch((signal) => memberService.getDashboard(signal), []);

  if (loading) return <Loader label="Loading member dashboard..." />;
  if (error) return <EmptyState title="Unable to load dashboard" message={error} />;

  const completion = data?.completionPercentage ?? 0;
  const membership = data?.membership;
  const latestNotices = STATIC_NOTICES.slice(0, 4);
  const upcomingEvents = data?.upcomingEvents || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Welcome, {user?.fullName || "Advocate"}</h1>
          <p>Overview of your Bar enrollment status, membership standing, dues, and official notices.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link to={PATHS.MEMBER_PROFILE} className="btn btn-sm btn-outline">
            Edit Profile
          </Link>
          <Link to={PATHS.MEMBER_MEMBERSHIP} className="btn btn-sm btn-primary">
            Manage Membership
          </Link>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span>Profile Completion</span>
          <strong>{completion}%</strong>
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${completion}%` }} />
          </div>
          <div className={styles.kpiSub}>
            Verification:{" "}
            <span className={`status-pill status-pill--${getStatusVariant(data?.verificationStatus)}`}>
              {data?.verificationStatus || "incomplete"}
            </span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span>Membership Standing</span>
          <strong>{membership?.membershipIdCode || "Pending"}</strong>
          <div className={styles.kpiSub}>
            {membership ? (
              <>
                {membership.categoryId?.name} &bull;{" "}
                <span className={`status-pill status-pill--${getStatusVariant(membership.status)}`}>
                  {membership.status}
                </span>
              </>
            ) : (
              "No active membership yet"
            )}
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span>Pending Payments</span>
          <strong>{data?.pendingPaymentsCount ?? 0}</strong>
          <div className={styles.kpiSub}>
            <Link to={PATHS.MEMBER_PAYMENTS} style={{ color: "var(--navy)", fontWeight: 700 }}>
              View fee portal &rarr;
            </Link>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span>Unread Notifications</span>
          <strong>{data?.unreadNotificationsCount ?? 0}</strong>
          <div className={styles.kpiSub}>
            <Link to={PATHS.MEMBER_NOTIFICATIONS} style={{ color: "var(--navy)", fontWeight: 700 }}>
              Open inbox &rarr;
            </Link>
          </div>
        </div>
      </div>

      <div className={styles.twoCol}>
        <section className={styles.panel}>
          <h2>Latest Official Notices</h2>
          {latestNotices.length === 0 ? (
            <EmptyState title="No recent notices" message="Check back later for circulars." />
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {latestNotices.map((n) => (
                <Link
                  key={n.id}
                  to={PATHS.NOTICES}
                  style={{
                    display: "block",
                    padding: "10px 12px",
                    border: "1px solid var(--line)",
                    borderRadius: 8,
                  }}
                >
                  <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>
                    {n.dateLabel}
                  </div>
                  <strong style={{ color: "var(--navy)", fontSize: 14 }}>{n.title}</strong>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <h2>Upcoming Bar Events</h2>
          {upcomingEvents.length === 0 ? (
            <EmptyState title="No upcoming events" message="Calendar events will appear here." />
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {upcomingEvents.map((ev) => (
                <div
                  key={ev._id}
                  style={{ padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 8 }}
                >
                  <div style={{ fontSize: 11.5, color: "var(--green)", fontWeight: 700 }}>
                    {formatDate(ev.eventDate)} &bull; {ev.venue}
                  </div>
                  <strong style={{ color: "var(--navy)", fontSize: 14 }}>{ev.title}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MemberDashboard;
