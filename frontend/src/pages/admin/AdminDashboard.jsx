import { Link } from "react-router-dom";
import { PATHS } from "../../constants/paths.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import Loader from "../../components/common/Loader/Loader.jsx";
import EmptyState from "../../components/common/EmptyState/EmptyState.jsx";
import { formatCurrency, formatDate, getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminDashboard = () => {
  const { data, loading, error } = useFetch((signal) => adminService.getOverview(signal), []);

  if (loading) return <Loader label="Loading administration overview..." />;
  if (error) return <EmptyState title="Unable to load admin overview" message={error} />;

  const stats = data?.stats || {};
  const registrations = data?.latestRegistrations || [];
  const recentNotices = data?.recentNotices || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Administration Overview</h1>
          <p>Live platform metrics, pending membership applications, fee receipts, and recent activity.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link to={PATHS.ADMIN_APPLICATIONS} className="btn btn-sm btn-primary">
            Review Applications ({stats.pendingApplications ?? 0})
          </Link>
          <Link to={PATHS.ADMIN_NOTICES} className="btn btn-sm btn-outline">
            Publish Notice
          </Link>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <span>Registered Members</span>
          <strong>{stats.totalMembers ?? 0}</strong>
        </div>
        <div className={styles.kpiCard}>
          <span>Active Memberships</span>
          <strong>{stats.activeMemberships ?? 0}</strong>
        </div>
        <div className={styles.kpiCard}>
          <span>Pending Applications</span>
          <strong>{stats.pendingApplications ?? 0}</strong>
        </div>
        <div className={styles.kpiCard}>
          <span>Expired Memberships</span>
          <strong>{stats.expiredMemberships ?? 0}</strong>
        </div>
        <div className={styles.kpiCard}>
          <span>Verified Fee Revenue</span>
          <strong>{formatCurrency(stats.totalPaymentsAmount ?? 0)}</strong>
        </div>
        <div className={styles.kpiCard}>
          <span>Verified Transactions</span>
          <strong>{stats.totalPaymentsCount ?? 0}</strong>
        </div>
      </div>

      <div className={styles.rowTwo}>
        <section className={styles.panel}>
          <h2>Latest Member Registrations</h2>
          {registrations.length === 0 ? (
            <EmptyState title="No recent registrations" message="New signups will appear here." />
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((u) => (
                    <tr key={u._id}>
                      <td><strong>{u.fullName}</strong></td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`status-pill status-pill--${getStatusVariant(u.accountStatus)}`}>
                          {u.accountStatus}
                        </span>
                      </td>
                      <td>{formatDate(u.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className={styles.panel}>
          <h2>Recent Notices</h2>
          {recentNotices.length === 0 ? (
            <EmptyState title="No notices" message="Published and draft notices appear here." />
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentNotices.map((n) => (
                    <tr key={n._id}>
                      <td><strong>{n.title}</strong></td>
                      <td>{n.category}</td>
                      <td>
                        <span className={`status-pill status-pill--${getStatusVariant(n.status)}`}>
                          {n.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default AdminDashboard;
