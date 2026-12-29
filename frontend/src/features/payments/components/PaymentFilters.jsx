import { useEffect, useState } from "react";
import { paymentAdminService } from "../services/paymentAdminService.js";
import styles from "../styles/PaymentDashboard.module.css";

const PaymentFilters = ({
  filters,
  selectedUser,
  onFilterChange,
  onSelectUser,
  onReset,
}) => {
  const [searchInput, setSearchInput] = useState(filters.search || "");
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState([]);
  const [userOpen, setUserOpen] = useState(false);

  useEffect(() => {
    setSearchInput(filters.search || "");
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput !== filters.search) {
        onFilterChange("search", searchInput);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput, filters.search, onFilterChange]);

  useEffect(() => {
    if (!userQuery.trim() || userQuery.trim().length < 2) {
      setUserResults([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await paymentAdminService.searchUsers(userQuery.trim(), controller.signal);
        setUserResults(res?.users || []);
        setUserOpen(true);
      } catch {
        // Ignore aborted or transient lookup errors
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [userQuery]);

  return (
    <div>
      <div className={styles.filtersGrid}>
        <input
          type="search"
          className="field"
          placeholder="Search Payment ID, Txn ID, User, Email, Mobile, Order/Receipt Ref..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />

        <select
          className="field"
          aria-label="Filter by payment method"
          value={filters.paymentMethod}
          onChange={(e) => onFilterChange("paymentMethod", e.target.value)}
        >
          <option value="ALL">All Methods</option>
          <option value="ONLINE">Online</option>
          <option value="CASH">Cash</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
          <option value="CHEQUE">Cheque</option>
          <option value="OTHER">Other</option>
        </select>

        <select
          className="field"
          aria-label="Filter by service type"
          value={filters.serviceType}
          onChange={(e) => onFilterChange("serviceType", e.target.value)}
        >
          <option value="ALL">All Services</option>
          <option value="MEMBERSHIP">Membership</option>
          <option value="DONATION">Donation</option>
          <option value="VAKALATNAMA">Vakalatnama</option>
          <option value="OTHER">Other</option>
        </select>

        <select
          className="field"
          aria-label="Filter by payment status"
          value={filters.paymentStatus}
          onChange={(e) => onFilterChange("paymentStatus", e.target.value)}
        >
          <option value="ALL">All Statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
          <option value="REFUNDED">Refunded</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div className={styles.userSearchBox} style={{ minWidth: 260, flex: "1 1 280px", maxWidth: 420 }}>
          {selectedUser ? (
            <div className={styles.selectedChip}>
              <span>
                User: <strong>{selectedUser.fullName}</strong> ({selectedUser.email})
              </span>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                style={{ padding: "2px 8px" }}
                onClick={() => {
                  onSelectUser(null);
                  setUserQuery("");
                }}
              >
                Clear
              </button>
            </div>
          ) : (
            <>
              <input
                type="text"
                className="field"
                placeholder="Filter by specific user (type name, email, or mobile)..."
                value={userQuery}
                onFocus={() => userResults.length > 0 && setUserOpen(true)}
                onBlur={() => setTimeout(() => setUserOpen(false), 180)}
                onChange={(e) => setUserQuery(e.target.value)}
              />
              {userOpen && userResults.length > 0 && (
                <div className={styles.userDropdown}>
                  {userResults.map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      className={styles.userOption}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectUser(u);
                        setUserQuery("");
                        setUserOpen(false);
                      }}
                    >
                      <strong>{u.fullName}</strong>
                      <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                        {u.email} &bull; {u.role}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <button type="button" className="btn btn-sm btn-outline" onClick={onReset}>
          Reset All Filters
        </button>
      </div>
    </div>
  );
};

export default PaymentFilters;
