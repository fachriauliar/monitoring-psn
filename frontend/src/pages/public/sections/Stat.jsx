function Stat({ color, label, value, icon }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>{icon}</div>

      <div className="stat-info">
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export default Stat;