import { useState } from "react";
import Modal from "../../components/common/Modal/Modal.jsx";
import {
  ROLES,
  ADMIN_ROLES,
  USER_PORTAL_ROLES,
  ROLE_LABELS,
  hasPermission,
} from "../../constants/roles.js";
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
  const canEditProfiles = hasPermission(currentUser, "profile:manage_all");
  const assignableRoles = isSuperAdmin ? Object.values(ROLES) : USER_PORTAL_ROLES;

  const [selectedUser, setSelectedUser] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState("");

  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    email: "",
    mobile: "",
  });
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");

  const [deletingUser, setDeletingUser] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [banner, setBanner] = useState({ type: "", text: "" });
  const debouncedSearch = useDebounce(search, 350);

  const { data, setData, loading, error, refetch } = useFetch(
    (signal) =>
      adminService.getUsers(
        { search: debouncedSearch, role: roleFilter, status: statusFilter, page, limit: 12 },
        signal
      ),
    [debouncedSearch, roleFilter, statusFilter, page]
  );

  const handleStatusChange = async (userId, accountStatus) => {
    try {
      await adminService.updateUserStatus(userId, { accountStatus });
      setData((prev) => ({
        ...prev,
        users: prev.users.map((user) =>
          user._id === userId ? { ...user, accountStatus } : user
        ),
      }));
      setBanner({ type: "ok", text: `Account status updated to ${accountStatus}.` });
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Status update failed." });
    }
  };

  const confirmDeactivateUser = async () => {
    if (!deletingUser) return;
    try {
      setDeleteLoading(true);
      await adminService.updateUserStatus(deletingUser._id, {
        accountStatus: "deactivated",
      });

      setData((prev) => ({
        ...prev,
        users: prev.users.map((user) =>
          user._id === deletingUser._id
            ? { ...user, accountStatus: "deactivated" }
            : user
        ),
      }));

      setBanner({
        type: "ok",
        text: `${deletingUser.fullName}'s account has been deactivated.`,
      });
      setDeletingUser(null);
    } catch (err) {
      setBanner({
        type: "err",
        text: err.message || "Unable to deactivate account.",
      });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleRoleChange = async (userId, role) => {
    try {
      await adminService.updateUserRole(userId, { role });
      setBanner({ type: "ok", text: `User role updated to ${ROLE_LABELS[role] || role}.` });
      refetch();
    } catch (err) {
      setBanner({ type: "err", text: err.message || "Role change failed." });
    }
  };

  const handleViewUser = async (userId) => {
    try {
      setViewLoading(true);
      setViewError("");
      setSelectedUser(null);
      const result = await adminService.getUserById(userId);
      setSelectedUser(result);
    } catch (err) {
      setViewError(err.message || "Unable to load user details.");
    } finally {
      setViewLoading(false);
    }
  };

  const handleEditUser = (user) => {
    setEditingUser(user);
    setEditForm({
      fullName: user.fullName || "",
      email: user.email || "",
      mobile: user.mobile || "",
    });
    setEditError("");
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      setEditLoading(true);
      setEditError("");
      const result = await adminService.updateUserDetails(editingUser._id, editForm);
      setData((prev) => ({
        ...prev,
        users: prev.users.map((user) =>
          user._id === editingUser._id ? { ...user, ...result.user } : user
        ),
      }));
      setEditingUser(null);
      setBanner({ type: "ok", text: "User details updated successfully." });
    } catch (err) {
      setEditError(err.message || "Unable to update user details.");
    } finally {
      setEditLoading(false);
    }
  };

  const users = data?.users || [];

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h1>Approved Users &amp; Roles</h1>
          <p>
            Manage approved accounts, inspect user profiles, update account details or roles, and suspend or deactivate access.
          </p>
        </div>
      </div>

      {banner.text && (
        <div className={banner.type === "ok" ? styles.bannerOk : styles.bannerErr}>{banner.text}</div>
      )}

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
          <select
            className="field"
            style={{ width: 210 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Approved Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>

        <DataTable
          loading={loading}
          error={error}
          rows={users}
          page={data?.page || 1}
          totalPages={data?.totalPages || 1}
          onPageChange={setPage}
          emptyTitle="No approved users found"
          columns={[
            {
              key: "fullName",
              header: "Account",
              render: (u) => (
                <div>
                  <strong>{u.fullName}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                    {u.email} &bull; {u.mobile}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                    Enrollment: {u.profile?.enrollmentNumber || "Not set"} &bull; Bar ID:{" "}
                    {u.membership?.membershipIdCode || "No Bar ID"}
                  </div>
                </div>
              ),
            },
            {
              key: "role",
              header: "Assigned Role",
              render: (u) => {
                const targetIsAdmin = ADMIN_ROLES.includes(u.role);
                const allowRoleEdit =
                  canManageRoles && u._id !== currentUser?.id && (isSuperAdmin || !targetIsAdmin);

                return allowRoleEdit ? (
                  <select
                    className="field"
                    style={{ minHeight: 30, padding: "3px 6px", width: 145, fontSize: 13 }}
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
                return (
                  <div className={styles.actionsCell}>
                    {canManageStatus && u._id !== currentUser?.id && canTouchTarget && (
                      u.accountStatus !== "active" ? (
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
                          className={`${styles.suspendBtn} btn btn-sm`}
                          onClick={() => handleStatusChange(u._id, "suspended")}
                        >
                          Suspend
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      className={styles.viewBtn}
                      title="View user details"
                      aria-label={`View ${u.fullName}`}
                      onClick={() => handleViewUser(u._id)}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>

                    {canEditProfiles && canTouchTarget && (
                      <button
                        type="button"
                        className={styles.viewBtn}
                        title="Edit user"
                        aria-label={`Edit ${u.fullName}`}
                        onClick={() => handleEditUser(u)}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
                        </svg>
                      </button>
                    )}

                    {canManageStatus &&
                      u._id !== currentUser?.id &&
                      canTouchTarget &&
                      u.accountStatus !== "deactivated" && (
                        <button
                          type="button"
                          className={styles.viewBtn}
                          title="Deactivate account"
                          aria-label={`Deactivate ${u.fullName}`}
                          onClick={() => setDeletingUser(u)}
                        >
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3 6h18" />
                            <path d="M8 6V4h8v2" />
                            <path d="m19 6-1 14H6L5 6" />
                            <path d="M10 11v5" />
                            <path d="M14 11v5" />
                          </svg>
                        </button>
                      )}
                  </div>
                );
              },
            },
          ]}
        />
      </section>

      {/* VIEW USER DETAILS MODAL */}
      <Modal
        isOpen={Boolean(selectedUser || viewLoading || viewError)}
        onClose={() => {
          setSelectedUser(null);
          setViewError("");
        }}
        title="User Details"
        maxWidth={650}
      >
        {viewLoading ? (
          <p>Loading user details...</p>
        ) : viewError ? (
          <p className={styles.bannerErr}>{viewError}</p>
        ) : selectedUser ? (
          <div className={styles.memberDetails}>
            <h3>{selectedUser.user?.fullName || "—"}</h3>
            <p><strong>Email:</strong> {selectedUser.user?.email || "—"}</p>
            <p><strong>Mobile:</strong> {selectedUser.user?.mobile || "—"}</p>
            <p>
              <strong>Role:</strong>{" "}
              {ROLE_LABELS[selectedUser.user?.role] || selectedUser.user?.role || "—"}
            </p>
            <p><strong>Account Status:</strong> {selectedUser.user?.accountStatus || "—"}</p>

            <hr />
            <h4>Professional Details</h4>
            <p>
              <strong>Enrollment Number:</strong>{" "}
              {selectedUser.profile?.enrollmentNumber || "Not set"}
            </p>
            <p>
              <strong>Designation:</strong>{" "}
              {selectedUser.profile?.professionalDesignation || "—"}
            </p>
            <p>
              <strong>State Bar Council:</strong>{" "}
              {selectedUser.profile?.stateBarCouncil || "—"}
            </p>

            <hr />
            <h4>Membership Details</h4>
            {selectedUser.memberships?.length ? (
              selectedUser.memberships.map((membership) => (
                <div key={membership._id}>
                  <p><strong>Bar ID:</strong> {membership.membershipIdCode || "—"}</p>
                  <p><strong>Status:</strong> {membership.status || "—"}</p>
                  <p>
                    <strong>Expiry Date:</strong>{" "}
                    {membership.expiryDate
                      ? new Date(membership.expiryDate).toLocaleDateString()
                      : "Lifetime / Ongoing"}
                  </p>
                  <hr />
                </div>
              ))
            ) : (
              <p>No membership records found.</p>
            )}
          </div>
        ) : null}
      </Modal>

      {/* EDIT USER MODAL */}
      <Modal
        isOpen={Boolean(editingUser)}
        onClose={() => {
          if (!editLoading) {
            setEditingUser(null);
            setEditError("");
          }
        }}
        title="Edit User Details"
        maxWidth={550}
      >
        <form onSubmit={handleSaveUser}>
          <div className={styles.memberDetails} style={{ display: "grid", gap: 10 }}>
            <label htmlFor="admin-edit-fullname">Full Name</label>
            <input
              id="admin-edit-fullname"
              className="field"
              type="text"
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              required
            />

            <label htmlFor="admin-edit-email">Email</label>
            <input
              id="admin-edit-email"
              className="field"
              type="email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              required
            />

            <label htmlFor="admin-edit-mobile">Mobile</label>
            <input
              id="admin-edit-mobile"
              className="field"
              type="text"
              value={editForm.mobile}
              onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
              required
            />

            {editError && <div className={styles.bannerErr}>{editError}</div>}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ marginTop: 8 }}
              disabled={editLoading}
            >
              {editLoading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>

      {/* DEACTIVATE ACCOUNT CONFIRMATION MODAL */}
      <Modal
        isOpen={Boolean(deletingUser)}
        onClose={() => {
          if (!deleteLoading) setDeletingUser(null);
        }}
        title="Deactivate User Account"
        maxWidth={450}
      >
        <div className={styles.memberDetails}>
          <p>
            Are you sure you want to deactivate{" "}
            <strong>{deletingUser?.fullName}</strong>?
          </p>
          <p>
            This revokes active sessions and prevents login until an administrator reactivates the account.
          </p>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              marginTop: 20,
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              disabled={deleteLoading}
              onClick={() => setDeletingUser(null)}
            >
              Cancel
            </button>

            <button
              type="button"
              className="btn btn-danger"
              disabled={deleteLoading}
              onClick={confirmDeactivateUser}
            >
              {deleteLoading ? "Deactivating..." : "Deactivate Account"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminUsers;
