import { useState } from "react";
import { ROLES, ADMIN_ROLES, MEMBER_ROLES, ROLE_LABELS, hasPermission } from "../../constants/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminUsers = () => {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN;
  const canManageStatus = hasPermission(currentUser, "user:manage_status");
  const canManageRoles = hasPermission(currentUser, "user:manage_roles");
  const assignableRoles = isSuperAdmin ? Object.values(ROLES) : MEMBER_ROLES;

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [banner, setBanner] = useState({ type: "", text: "" });
  const debouncedSearch = useDebounce(search, 350);

  const { data, setData, loading, error, refetch } = useFetch(
    (signal) =>
      adminService.getUsers({ search: debouncedSearch, role: roleFilter, page, limit: 12 }, signal),
    [debouncedSearch, roleFilter, page]
  );

  // const handleStatusChange = async (userId, accountStatus) => {
  //   try {
  //     await adminService.updateUserStatus(userId, { accountStatus });
  //     setBanner({ type: "ok", text: `Account status updated to ${accountStatus}.` });
  //     refetch();
  //   } catch (err) {
  //     setBanner({ type: "err", text: err.message || "Status update failed." });
  //   }
  // };



const handleStatusChange = async (userId, accountStatus) => {
  try {
    await adminService.updateUserStatus(userId, { accountStatus });

    // Update only the changed user's status
    setData((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user._id === userId
          ? { ...user, accountStatus }
          : user
      ),
    }));

    setBanner({
      type: "ok",
      text: `Account status updated to ${accountStatus}.`,
    });

  } catch (err) {
    setBanner({
      type: "err",
      text: err.message || "Status update failed.",
    });
  }
};




  const handleRoleChange = async (userId, role) => {
    try {
      await adminService.updateUserRole(userId, { role });
      setBanner({ type: "ok", text: `User role updated to ${role}.` });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Role change failed." });
    }
  };

  const users = data?.users || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>User &amp; Role Management</h1>
          <p>Search accounts, activate/suspend access, and assign RBAC privileges (Super Admin only for role changes).</p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

      {/* <section className={styles.panel}> */}

<section className={`${styles.panel} ${styles.usersPanel}`}>


        <div className={styles.toolbar}>
          <input
            className="field"
            type="search"
            style={{ maxWidth: 340 }}
            placeholder="Search name, email, or phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <select
            className="field"
            style={{ width: 200 }}
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Roles</option>
            {Object.values(ROLES).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] || r}
              </option>
            ))}
          </select>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={users}
          page={data?.page || 1}
          totalPages={data?.totalPages || 1}
          onPageChange={setPage}
          columns={[
            {
              key: "fullName",
              header: "Account",
              render: (u) => (
                <div>
                  <strong>{u.fullName}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{u.email} &bull; {u.mobile}</div>
                </div>
              ),
            },
            {
              key: "enrollment",
              header: "Enrollment / Bar ID",
              render: (u) => (
                <div style={{ fontSize: 12.5 }}>
                  <div>{u.profile?.enrollmentNumber || "Not set"}</div>
                  <div style={{ color: "var(--muted)" }}>{u.membership?.membershipIdCode || "No Bar ID"}</div>
                </div>
              ),
            },
            {
              key: "role",
              header: "Role",
              render: (u) => {
                const targetIsAdmin = ADMIN_ROLES.includes(u.role);
                const allowRoleEdit =
                  canManageRoles && u._id !== currentUser?.id && (isSuperAdmin || !targetIsAdmin);
                return allowRoleEdit ? (
                  <select
                    className="field"
                    style={{ minHeight: 34, padding: "4px 8px", width: 165 }}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u._id, e.target.value)}
                  >
                    {assignableRoles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r] || r}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="status-pill status-pill--neutral">
                    {ROLE_LABELS[u.role] || u.role}
                  </span>
                );
              },
            },
            {
              key: "accountStatus",
              header: "Status",
              render: (u) => (
                <span className={`status-pill status-pill--${getStatusVariant(u.accountStatus)}`}>
                  {u.accountStatus}
                </span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              render: (u) => {
                const canTouchTarget = isSuperAdmin || !ADMIN_ROLES.includes(u.role);
                return canManageStatus && u._id !== currentUser?.id && canTouchTarget ? (
                  <div className={styles.actionsCell}>
                    {u.accountStatus !== "active" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => handleStatusChange(u._id, "active")}
                      >
                        Activate
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleStatusChange(u._id, "suspended")}
                      >
                        Suspend
                      </button>
                    )}
                  </div>
                ) : (
                  "—"
                );
              },
            },
          ]}
        />
      </section>
    </div>
  );
};

export default AdminUsers;
