export default function Toasts({ toasts, dismiss }) {
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <div className="toast-icon">{t.kind === "pending" ? <span className="spinner" /> : t.kind === "success" ? "✓" : "!"}</div>
          <div className="toast-text">
            <b>{t.title}</b>
            {t.body && <div>{t.body}</div>}
            {t.link && (
              <a href={t.link} target="_blank" rel="noreferrer">
                View on Etherscan ↗
              </a>
            )}
          </div>
          <button className="toast-x" onClick={() => dismiss(t.id)}>
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
