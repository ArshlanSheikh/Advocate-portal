import styles from "./Pagination.module.css";

const Pagination = ({ page, totalPages, onPageChange }) => {
  if (!totalPages || totalPages <= 1) return null;

  return (
    <div className={styles.pagination}>
      <span>
        Page <strong>{page}</strong> of <strong>{totalPages}</strong>
      </span>
      <div className={styles.controls}>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          &lsaquo; Previous
        </button>
        <button
          type="button"
          className="btn btn-sm btn-outline"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next &rsaquo;
        </button>
      </div>
    </div>
  );
};

export default Pagination;
