// MediStock Pro — Background Runner
//
// Runs in Android's WorkManager periodically (roughly every 15 minutes,
// best-effort — Android may delay this further under battery optimization).
// This file has NO access to the app's IndexedDB — it only knows what the
// main app (index.html) last told it, via the shared CapacitorKV store.
//
// Two events:
//  - 'saveAlertData'  : called from the main app whenever it has fresh counts
//                        to report. Just stores the snapshot.
//  - 'checkAlerts'    : the periodic tick. Compares the latest snapshot to
//                        what was last notified, and fires a real device
//                        notification only for whatever actually changed —
//                        so it doesn't repeat the same alert every 15 min.

addEventListener('testNotification', (resolve, reject, args) => {
  try {
    CapacitorNotifications.schedule([{
      id: 999999,
      title: 'MediStock Pro — Test',
      body: 'If you can see this, background notifications work. The 15-minute timer is the only remaining question.',
      schedule: null
    }]);
    resolve();
  } catch (err) {
    reject(err);
  }
});

addEventListener('saveAlertData', (resolve, reject, args) => {
  try {
    CapacitorKV.set('alertSnapshot', JSON.stringify(args || {}));
    resolve();
  } catch (err) {
    reject(err);
  }
});

addEventListener('checkAlerts', (resolve, reject, args) => {
  try {
    const rawSnap = CapacitorKV.get('alertSnapshot');
    if (!rawSnap) { resolve(); return; }
    const snap = JSON.parse(rawSnap);
    const prefs = snap.prefs || {};

    const rawLast = CapacitorKV.get('lastNotifiedSnapshot');
    const last = rawLast ? JSON.parse(rawLast) : {};

    const notifications = [];
    let id = Math.floor(Date.now() / 1000) % 1000000; // simple unique-ish id per batch

    function maybeNotify(enabled, count, lastCount, title, singular, plural) {
      if (!enabled) return;
      if (!count || count <= 0) return;
      if (count === lastCount) return; // nothing new since last notification
      notifications.push({
        id: id++,
        title: title,
        body: `${count} ${count === 1 ? singular : plural}.`,
        schedule: null
      });
    }

    maybeNotify(prefs.notifyLowStock, snap.lowStockCount, last.lowStockCount,
      'MediStock Pro — Low Stock', 'medicine needs restocking', 'medicines need restocking');
    maybeNotify(prefs.notifyExpired, snap.expiredCount, last.expiredCount,
      'MediStock Pro — Expired Stock', 'batch has expired', 'batches have expired');
    maybeNotify(prefs.notifySoon, snap.expiringSoonCount, last.expiringSoonCount,
      'MediStock Pro — Expiring Soon', 'batch is expiring within 30 days', 'batches are expiring within 30 days');
    maybeNotify(prefs.notifyCredit, snap.creditOverdueCount, last.creditOverdueCount,
      'MediStock Pro — Overdue Credit', 'customer is overdue on payment', 'customers are overdue on payment');

    if (notifications.length > 0) {
      CapacitorNotifications.schedule(notifications);
      CapacitorKV.set('lastNotifiedSnapshot', JSON.stringify(snap));
    }
    resolve();
  } catch (err) {
    reject(err);
  }
});
