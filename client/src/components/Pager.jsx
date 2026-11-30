// Previous / next page controls. `total` comes from the X-Total-Count header.
function Pager({ page, pageSize, total, onChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <nav className="pager" aria-label="Pages">
      <button
        type="button"
        className="btn btn-ghost btn-small"
        onClick={() => onChange(page - 1)}
        disabled={!hasPrevious}
      >
        ← Previous
      </button>
      <span className="pager-current">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-small"
        onClick={() => onChange(page + 1)}
        disabled={!hasNext}
      >
        Next →
      </button>
    </nav>
  );
}

export default Pager;
