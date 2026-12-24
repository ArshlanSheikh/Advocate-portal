import { useState } from "react";
import Modal from "../../components/common/Modal/Modal.jsx";
import { ROLES, hasPermission } from "../../constants/roles.js";
import { useAuth } from "../../hooks/useAuth.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { useFetch } from "../../hooks/useFetch.js";
import { adminService } from "../../services/adminService.js";
import DataTable from "../../components/admin/DataTable/DataTable.jsx";
import { getStatusVariant } from "../../utils/formatters.js";
import styles from "./AdminPages.module.css";

const AdminUsers = () => {
  const { user: currentUser } = useAuth();
  const canManageStatus = hasPermission(currentUser, "user:manage_status");
  const canManageRoles = hasPermission(currentUser, "rbac:manage");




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





const handleDeleteUser = (user) => {
  setDeletingUser(user);
};


const confirmDeleteUser = async () => {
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
      setBanner({ type: "ok", text: `User role updated to ${role}.` });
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
    setViewError(err.message || "Unable to load member details.");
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

  try {
    setEditLoading(true);
    setEditError("");

    const result = await adminService.updateUserDetails(
      editingUser._id,
      editForm
    );

    setData((prev) => ({
      ...prev,
      users: prev.users.map((user) =>
        user._id === editingUser._id
          ? { ...user, ...result.user }
          : user
      ),
    }));

    setEditingUser(null);

    setBanner({
      type: "ok",
      text: "Member details updated successfully.",
    });
  } catch (err) {
    setEditError(err.message || "Unable to update member details.");
  } finally {
    setEditLoading(false);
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
            <option value={ROLES.MEMBER}>Member</option>
            <option value={ROLES.COMMITTEE_STAFF}>Committee Staff</option>
            <option value={ROLES.ADMIN}>Admin</option>
            <option value={ROLES.SUPER_ADMIN}>Super Admin</option>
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



            // {
            //   key: "fullName",
            //   header: "Account",
            //   render: (u) => (
            //     <div>
            //       <strong>{u.fullName}</strong>
            //       <div style={{ fontSize: 12, color: "var(--muted)" }}>{u.email} &bull; {u.mobile}</div>
            //     </div>
            //   ),
            // },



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
        Enrollment: {u.profile?.enrollmentNumber || "Not set"}
        {" • "}
        Bar ID: {u.membership?.membershipIdCode || "No Bar ID"}
      </div>
    </div>
  ),
},











            // {
            //   key: "enrollment",
            //   header: "Enrollment / Bar ID",
            //   render: (u) => (
            //     <div style={{ fontSize: 12.5 }}>
            //       <div>{u.profile?.enrollmentNumber || "Not set"}</div>
            //       <div style={{ color: "var(--muted)" }}>{u.membership?.membershipIdCode || "No Bar ID"}</div>
            //     </div>
            //   ),
            // },
            {
              key: "role",
              header: "Role",
              render: (u) =>
                canManageRoles && u._id !== currentUser?.id ? (
                  <select
                    className="field"
                    style={{ minHeight: 30, padding: "3px 6px", width: 135, fontSize: 13
                     }}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u._id, e.target.value)}
                  >
                    <option value={ROLES.MEMBER}>Member</option>
                    <option value={ROLES.COMMITTEE_STAFF}>Committee Staff</option>
                    <option value={ROLES.ADMIN}>Admin</option>
                    <option value={ROLES.SUPER_ADMIN}>Super Admin</option>
                  </select>
                ) : (
                  <span className="status-pill status-pill--neutral">{u.role}</span>
                ),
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
            // {
            //   key: "actions",
            //   header: "Actions",
            //   render: (u) =>
            //     canManageStatus && u._id !== currentUser?.id ? (
            //       <div className={styles.actionsCell}>
            //         {u.accountStatus !== "active" ? (
            //           <button
            //             type="button"
            //             className="btn btn-sm btn-primary"
            //             onClick={() => handleStatusChange(u._id, "active")}
            //           >
            //             Activate
            //           </button>
            //         ) : (
            //           <button
            //             type="button"
            //             className="btn btn-sm btn-danger"
            //             onClick={() => handleStatusChange(u._id, "suspended")}
            //           >
            //             Suspend
            //           </button>
            //         )}
            //       </div>
            //     ) : (
            //       "—"
            //     ),
            // },





// {
//   key: "actions",
//   header: "Actions",
//   render: (u) => (
//     <div className={styles.actionsCell}>
//       <button
//         type="button"
//         className={styles.viewBtn}
//         title="View member"
//         aria-label={`View ${u.fullName}`}
//         onClick={() => handleViewUser(u._id)}
//       // >
//       //   &#128065;
//       // </button>


// >
//   <svg
//     xmlns="http://www.w3.org/2000/svg"
//     width="18"
//     height="18"
//     viewBox="0 0 24 24"
//     fill="none"
//     stroke="currentColor"
//     strokeWidth="1.8"
//     strokeLinecap="round"
//     strokeLinejoin="round"
//     aria-hidden="true"
//   >
//     <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
//     <circle cx="12" cy="12" r="3" />
//   </svg>
// </button>





// <button
//   type="button"
//   className={styles.viewBtn}
//   title="Edit member"
//   aria-label={`Edit ${u.fullName}`}
//   onClick={() => handleEditUser(u)}
// >
//   <svg
//     xmlns="http://www.w3.org/2000/svg"
//     width="18"
//     height="18"
//     viewBox="0 0 24 24"
//     fill="none"
//     stroke="currentColor"
//     strokeWidth="1.8"
//     strokeLinecap="round"
//     strokeLinejoin="round"
//     aria-hidden="true"
//   >
//     <path d="M12 20h9" />
//     <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
//   </svg>
// </button>



// {canManageStatus &&
//   u._id !== currentUser?.id &&
//   (u.role !== "super_admin" || currentUser?.role === "super_admin") &&
//   u.accountStatus !== "deactivated" && (
//     <button
//       type="button"
//       className={styles.viewBtn}
//       title="Permanently delete account"
//       aria-label={`Permanently delete ${u.fullName}`}
//       onClick={() => setDeletingUser(u)}
//     >
//       <svg
//         xmlns="http://www.w3.org/2000/svg"
//         width="18"
//         height="18"
//         viewBox="0 0 24 24"
//         fill="none"
//         stroke="currentColor"
//         strokeWidth="1.8"
//         strokeLinecap="round"
//         strokeLinejoin="round"
//         aria-hidden="true"
//       >
//         <path d="M3 6h18" />
//         <path d="M8 6V4h8v2" />
//         <path d="m19 6-1 14H6L5 6" />
//         <path d="M10 11v5" />
//         <path d="M14 11v5" />
//       </svg>
//     </button>
// )}










//       {canManageStatus && u._id !== currentUser?.id && (
//         u.accountStatus !== "active" ? (
//           <button
//             type="button"
//             className="btn btn-sm btn-primary"
//             onClick={() => handleStatusChange(u._id, "active")}
//           >
//             Activate
//           </button>
//         ) : (
//           <button
//             type="button"
//             className="btn btn-sm btn-danger"
//             onClick={() => handleStatusChange(u._id, "suspended")}
//           >
//             Suspend
//           </button>
//         )
//       )}


//     </div>
//   ),
// },




{
  key: "actions",
  header: "Actions",
  render: (u) => (
    <div className={styles.actionsCell}>

      {/* SUSPEND / ACTIVATE FIRST */}
      {canManageStatus && u._id !== currentUser?.id && (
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

      {/* VIEW ICON */}
      <button
        type="button"
        className={styles.viewBtn}
        title="View member"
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
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>

      {/* EDIT ICON */}
      <button
        type="button"
        className={styles.viewBtn}
        title="Edit member"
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
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </svg>
      </button>

      {/* PERMANENT DELETE UI ONLY */}
      {canManageStatus &&
        u._id !== currentUser?.id &&
        (u.role !== "super_admin" || currentUser?.role === "super_admin") &&
        u.accountStatus !== "deactivated" && (
          <button
            type="button"
            className={styles.viewBtn}
            title="Permanently delete account"
            aria-label={`Permanently delete ${u.fullName}`}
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
  ),
},











          ]}
        />
      </section>





   {/* VIEW MEMBER DETAILS MODAL */}
      <Modal
        isOpen={!!selectedUser || viewLoading || !!viewError}
        onClose={() => {
          setSelectedUser(null);
          setViewError("");
        }}
        title="Member Details"
        maxWidth={650}
      >
        {viewLoading ? (
          <p>Loading member details...</p>
        ) : viewError ? (
          <p>{viewError}</p>
        ) : selectedUser ? (
          <div className={styles.memberDetails}>
            <h3>{selectedUser.user?.fullName || "—"}</h3>

            <p><strong>Email:</strong> {selectedUser.user?.email || "—"}</p>
            <p><strong>Mobile:</strong> {selectedUser.user?.mobile || "—"}</p>
            <p><strong>Role:</strong> {selectedUser.user?.role || "—"}</p>
            <p><strong>Account Status:</strong> {selectedUser.user?.accountStatus || "—"}</p>

            <hr />

            <h4>Professional Details</h4>

            <p><strong>Enrollment Number:</strong> {selectedUser.profile?.enrollmentNumber || "Not set"}</p>
            <p><strong>Designation:</strong> {selectedUser.profile?.professionalDesignation || "—"}</p>
            <p><strong>State Bar Council:</strong> {selectedUser.profile?.stateBarCouncil || "—"}</p>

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
                      : "—"}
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

{/* EDIT MEMBER MODAL */}
<Modal
  isOpen={!!editingUser}
  onClose={() => {
    if (!editLoading) {
      setEditingUser(null);
      setEditError("");
    }
  }}
  title="Edit Member"
  maxWidth={550}
>
  <form onSubmit={handleSaveUser}>
    <div className={styles.memberDetails}>
      <label>Full Name</label>
      <input
        className="field"
        type="text"
        value={editForm.fullName}
        onChange={(e) =>
          setEditForm({ ...editForm, fullName: e.target.value })
        }
        required
      />

      <label>Email</label>
      <input
        className="field"
        type="email"
        value={editForm.email}
        onChange={(e) =>
          setEditForm({ ...editForm, email: e.target.value })
        }
        required
      />

      <label>Mobile</label>
      <input
        className="field"
        type="text"
        value={editForm.mobile}
        onChange={(e) =>
          setEditForm({ ...editForm, mobile: e.target.value })
        }
        required
      />

      {editError && <p style={{ color: "red" }}>{editError}</p>}

      <button
        type="submit"
        className="btn btn-primary"
        style={{ marginTop: "16px" }}
        disabled={editLoading}
      >
        {editLoading ? "Saving..." : "Save Changes"}
      </button>
    </div>
  </form>
</Modal>




{/* PERMANENT DELETE CONFIRMATION MODAL */}
<Modal
  isOpen={!!deletingUser}
  onClose={() => setDeletingUser(null)}
  title="Permanently Delete Member"
  maxWidth={450}
>
  <div className={styles.memberDetails}>
    <p>
      Are you sure you want to permanently delete{" "}
      <strong>{deletingUser?.fullName}</strong>?
    </p>

    <p>
      This action cannot be undone. All associated account
      data may be permanently removed.
    </p>

    <div
      style={{
        display: "flex",
        justifyContent: "flex-end",
        gap: "10px",
        marginTop: "20px",
      }}
    >
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => setDeletingUser(null)}
      >
        Cancel
      </button>

      <button
        type="button"
        className="btn btn-danger"
        onClick={() => setDeletingUser(null)}
      >
        Permanently Delete
      </button>
    </div>
  </div>
</Modal>




    </div>
  );
};

export default AdminUsers;
