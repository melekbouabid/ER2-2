import { getReservations, isUpcoming, getSpecialNote } from '../store'

export default function Manifest() {
  const upcoming = getReservations()
    .filter(isUpcoming)
    .sort((a, b) => ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || '')))

  return (
    <div className="panel">
      <h3 style={{ marginBottom: '.65rem' }}>Liste des joueurs à venir</h3>
      {!upcoming.length ? (
        <div className="empty">Aucune réservation à venir.</div>
      ) : (
        <ul className="manifest-list">
          {upcoming.map((r, i) => (
            <li key={r.id || i} className="manifest-item">
              <div className="manifest-head">
                <strong>{r.scenario || '-'}</strong>
                <span className="pill">{r.date || '-'} {r.time || '-'}</span>
              </div>
              <div className="manifest-meta">
                Joueurs : {r.players || '-'} | Contact : {r.name || '-'} / {r.phone || '-'} / {r.email || '-'}
              </div>
              <div className="manifest-meta">Notes spéciales : {getSpecialNote(r)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
