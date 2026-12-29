import { useCallback, useEffect, useMemo, useState } from "react";
import Loader from "../../../components/common/Loader/Loader.jsx";
import EmptyState from "../../../components/common/EmptyState/EmptyState.jsx";
import { paymentAdminService } from "../services/paymentAdminService.js";
import PaymentTimelineFilter from "../components/PaymentTimelineFilter.jsx";
import PaymentSummary from "../components/PaymentSummary.jsx";
import PaymentAnalytics from "../components/PaymentAnalytics.jsx";
import PaymentFilters from "../components/PaymentFilters.jsx";
import PaymentTable from "../components/PaymentTable.jsx";
import styles from "../styles/PaymentDashboard.module.css";

const INITIAL_FILTERS = {
  search: "",
  paymentMethod: "ALL",
  serviceType: "ALL",
  paymentStatus: "ALL",
  userId: "",
};

const PaymentDashboard = () => {
  const [timeline, setTimeline] = useState("all_time");
  const [customDates, setCustomDates] = useState({ startDate: "", endDate: "" });
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [selectedUser, setSelectedUser] = useState(null);
  const [page, setPage] = useState(1);

  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [ledger, setLedger] = useState({ payments: [], pagination: {} });

  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const sharedParams = useMemo(() => {
    const p = { timeline };
    if (timeline === "custom") {
      if (customDates.startDate) p.startDate = customDates.startDate;
      if (customDates.endDate) p.endDate = customDates.endDate;
    }
    if (filters.paymentMethod !== "ALL") p.paymentMethod = filters.paymentMethod;
    if (filters.serviceType !== "ALL") p.serviceType = filters.serviceType;
    if (filters.paymentStatus !== "ALL") p.paymentStatus = filters.paymentStatus;
    if (filters.userId) p.userId = filters.userId;
    if (filters.search.trim()) p.search = filters.search.trim();
    return p;
  }, [timeline, customDates, filters]);

  // Fetch Overview & Analytics whenever timeline/filters/refresh change
  useEffect(() => {
    if (
      timeline === "custom" &&
      customDates.startDate &&
      customDates.endDate &&
      customDates.endDate < customDates.startDate
    ) {
      setError("End date must be on or after start date.");
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");

    Promise.all([
      paymentAdminService.getOverview(sharedParams, controller.signal),
      paymentAdminService.getAnalytics(sharedParams, controller.signal),
    ])
      .then(([ovRes, anRes]) => {
        setOverview(ovRes?.overview || null);
        setAnalytics(anRes || null);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Unable to load payment dashboard data.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [sharedParams, timeline, customDates, refreshTick]);

  // Fetch Paginated Transaction Table whenever filters, page, or refresh change
  useEffect(() => {
    if (
      timeline === "custom" &&
      customDates.startDate &&
      customDates.endDate &&
      customDates.endDate < customDates.startDate
    ) {
      return undefined;
    }

    const controller = new AbortController();
    setTableLoading(true);

    paymentAdminService
      .getPayments({ ...sharedParams, page, limit: 15 }, controller.signal)
      .then((res) => {
        setLedger({
          payments: res?.payments || [],
          pagination: res?.pagination || { page: 1, limit: 15, totalRecords: 0, totalPages: 1 },
        });
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Unable to load transaction list.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setTableLoading(false);
      });

    return () => controller.abort();
  }, [sharedParams, page, timeline, customDates, refreshTick]);

  const handleFilterChange = useCallback((key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSelectUser = useCallback((userObj) => {
    setPage(1);
    setSelectedUser(userObj);
    setFilters((prev) => ({ ...prev, userId: userObj?._id || "" }));
  }, []);

  const handleTimelineChange = useCallback((nextTimeline) => {
    setPage(1);
    setTimeline(nextTimeline);
  }, []);

  const handleCustomDatesChange = useCallback((nextDates) => {
    setPage(1);
    setCustomDates(nextDates);
  }, []);

  const handleReset = useCallback(() => {
    setTimeline("all_time");
    setCustomDates({ startDate: "", endDate: "" });
    setFilters(INITIAL_FILTERS);
    setSelectedUser(null);
    setPage(1);
  }, []);

  const handleExportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      await paymentAdminService.downloadCsvExport(sharedParams);
    } catch (err) {
      setError(err.message || "Unable to export CSV report.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={styles.pageWrap}>
      <div className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>FINANCE &amp; COLLECTIONS (READ-ONLY)</span>
          <h1>Payment Management Dashboard</h1>
          <p>
            Centralized financial analytics, service-wise collections, transaction search, and audit
            inspection across the Bar Association portal.
          </p>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setRefreshTick((t) => t + 1)}
          >
            Refresh Data
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={exporting}
            onClick={handleExportCsv}
          >
            {exporting ? "Exporting CSV..." : "Export CSV Report"}
          </button>
        </div>
      </div>

      <PaymentTimelineFilter
        timeline={timeline}
        startDate={customDates.startDate}
        endDate={customDates.endDate}
        onTimelineChange={handleTimelineChange}
        onCustomDatesChange={handleCustomDatesChange}
      />

      {error && <div className={styles.bannerErr}>{error}</div>}

      {loading && !overview ? (
        <Loader label="Loading payment summary and analytics..." />
      ) : !overview ? (
        <EmptyState title="No overview available" message="Unable to retrieve payment statistics." />
      ) : (
        <>
          <PaymentSummary overview={overview} />
          <PaymentAnalytics analytics={analytics} />
        </>
      )}

      <section className={styles.panel} aria-label="Transaction management">
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Transaction Ledger</h2>
          <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
            Read-only view &bull; All filters apply across summary, charts, ledger, and CSV export
          </span>
        </div>

        <PaymentFilters
          filters={filters}
          selectedUser={selectedUser}
          onFilterChange={handleFilterChange}
          onSelectUser={handleSelectUser}
          onReset={handleReset}
        />

        {tableLoading ? (
          <Loader label="Loading transactions..." />
        ) : (
          <PaymentTable
            payments={ledger.payments}
            pagination={ledger.pagination}
            onPageChange={setPage}
          />
        )}
      </section>
    </div>
  );
};

export default PaymentDashboard;
