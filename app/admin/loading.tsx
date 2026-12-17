// Shown in the main column while an admin page loads (menu clicks, version switches).
export default function AdminLoading() {
  return (
    <div className="adm-loading" role="status" aria-label="…">
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}
