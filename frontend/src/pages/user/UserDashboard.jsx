import { Link } from "react-router-dom";
import { PATHS } from "../../constants/paths.js";
import { ROLE_DASHBOARD_CONFIG, ROLE_LABELS } from "../../constants/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useFetch } from "../../hooks/useFetch.js";
import { userService } from "../../services/userService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatDate, getStatusVariant } from "../../utils/formatters.js";
import { STATIC_NOTICES } from "../../data/staticNotices.js";
import styles from "./UserPages.module.css";

const UserDashboard = () => {
  const { user } = useAuth();
  const { data, loading, error } = useFetch((signal) => userService.getDashboard(signal), []);

  if (loading) return <Loader label="Loading user dashboard..." />;
  if (error) return <EmptyState title="Unable to load dashboard" message={error} />;

  const completion = data?.profile?.completionPercentage ?? data?.completionPercentage ?? 0;
  const verificationStatus = data?.profile?.verificationStatus || data?.verificationStatus || "incomplete";
  const membership = data?.membership;
  const latestNotices = STATIC_NOTICES.slice(0, 4);
  const upcomingEvents = data?.upcomingEvents || [];
  const portalMeta = ROLE_DASHBOARD_CONFIG[user?.role];
  const roleLabel = ROLE_LABELS[user?.role] || user?.role || "User";

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Welcome, {user?.fullName || "User"}</h1>
          <p>
            <strong>{roleLabel}</strong> &bull;{" "}
            {portalMeta?.subtitle || "Overview of your user profile, Bar standing, dues, and official notices."}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link to={PATHS.USER_PROFILE} className="btn btn-sm btn-outline">
            Edit Profile
          </Link>
          <Link to={PATHS.USER_MEMBERSHIP} className="btn btn-sm btn-primary">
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
            <span className={`status-pill status-pill--${getStatusVariant(verificationStatus)}`}>
              {verificationStatus}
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
            <Link to={PATHS.USER_PAYMENTS} style={{ color: "var(--navy)", fontWeight: 700 }}>
              View fee portal &rarr;
            </Link>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <span>Unread Notifications</span>
          <strong>{data?.unreadNotificationsCount ?? 0}</strong>
          <div className={styles.kpiSub}>
            <Link to={PATHS.USER_NOTIFICATIONS} style={{ color: "var(--navy)", fontWeight: 700 }}>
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

export default UserDashboard;
