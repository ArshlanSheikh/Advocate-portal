import { useFetch } from "../../hooks/useFetch.js";
import { memberService } from "../../services/memberService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatDate } from "../../utils/formatters.js";
import styles from "./MemberPages.module.css";

const MemberNotifications = () => {
  const { data, loading, error, refetch } = useFetch((signal) => memberService.getNotifications({}, signal), []);
  const notifications = data?.notifications || [];

  const handleMarkOne = async (id) => {
    await memberService.markNotificationRead(id);
    refetch();
  };

  const handleMarkAll = async () => {
    await memberService.markAllNotificationsRead();
    refetch();
  };

  if (loading) return <Loader label="Loading notifications..." />;
  if (error) return <EmptyState title="Unable to load notifications" message={error} />;

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Notifications</h1>
          <p>Membership status updates, document verifications, fee receipts, and circular alerts.</p>
        </div>
        {notifications.some((n) => !n.isRead) && (
          <button type="button" className="btn btn-sm btn-outline" onClick={handleMarkAll}>
            Mark All as Read
          </button>
        )}
      </div>

      <section className={styles.panel}>
        {notifications.length === 0 ? (
          <EmptyState title="No notifications" message="You are all caught up." />
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {notifications.map((n) => (
              <div
                key={n._id}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: "1px solid var(--line)",
                  background: n.isRead ? "#fff" : "var(--cream)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 11.5, color: "var(--muted)", fontWeight: 700 }}>
                    {formatDate(n.createdAt)} &bull; {n.type || "system"}
                  </div>
                  <strong style={{ color: "var(--navy)" }}>{n.title}</strong>
                  <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--ink)" }}>{n.message}</p>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => handleMarkOne(n._id)}
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default MemberNotifications;
