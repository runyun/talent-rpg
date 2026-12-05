// Data v11 -> v12 (spec 4.16, 4.17): Dares. The player gets dares and dareLog (both empty); nothing
// else changes. Any error aborts the upgrade transaction so the old data stays as it was (S483
// shows, the next open tries again).

/** The v12 player (extra fields only). */
export function playerToV12(p) {
  if (!p) return p;
  return { ...p, dares: p.dares || [], dareLog: p.dareLog || [] };
}

/** The upgrade step. */
export function migrateV11toV12(db, tx) {
  const req = tx.objectStore('player').get('me');
  req.onsuccess = () => {
    try {
      if (req.result) tx.objectStore('player').put(playerToV12(req.result));
    } catch (err) {
      console.error('Migration to v12 failed', err);
      tx.abort();
    }
  };
}
