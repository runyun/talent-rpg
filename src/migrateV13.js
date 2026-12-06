// Data v12 -> v13 (spec 4.3, 4.18): each talent gets kind 'measured' (every existing talent stays
// Measured, Social and Spiritual too) and count null. Any error aborts the upgrade transaction so
// the old data stays as it was (S483 shows, the next open tries again).

/** A talent in v13 (the extra fields only). */
export function talentToV13(t) {
  if (!t) return t;
  return { ...t, kind: t.kind || 'measured', count: t.kind === 'count' ? (t.count || 0) : null };
}

/** The upgrade step. */
export function migrateV12toV13(db, tx) {
  const req = tx.objectStore('talents').getAll();
  req.onsuccess = () => {
    try {
      for (const t of req.result) tx.objectStore('talents').put(talentToV13(t));
    } catch (err) {
      console.error('Migration to v13 failed', err);
      tx.abort();
    }
  };
}
