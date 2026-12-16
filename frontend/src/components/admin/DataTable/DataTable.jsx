import Loader from "../../common/Loader/Loader.jsx";
import EmptyState from "../../common/EmptyState/EmptyState.jsx";
import Pagination from "../../common/Pagination/Pagination.jsx";
import styles from "../../../pages/admin/AdminPages.module.css";

const DataTable = ({
  columns = [],
  rows = [],
  loading = false,
  error = "",
  emptyTitle = "No records found",
  emptyMessage = "No matching entries available.",
  page = 1,
  totalPages = 1,
  onPageChange = null,
}) => {
  if (loading) return <Loader label="Loading records..." />;
  if (error) return <EmptyState title="Unable to load data" message={error} />;
  if (!rows.length) return <EmptyState title={emptyTitle} message={emptyMessage} />;

  return (
    <div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={row._id || row.id || idx}>
                {columns.map((col) => (
                  <td key={col.key}>{col.render ? col.render(row) : row[col.key] ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onPageChange && (
        <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} />
      )}
    </div>
  );
};

export default DataTable;
