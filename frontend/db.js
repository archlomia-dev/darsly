/**
 * DARSLY shared DB client (static-safe)
 * Uses Cloudflare Worker proxy (no GitHub token in frontend).
 */
(function () {
  'use strict';
  var CFG = window.DARSLY_CONFIG || {};
  function base() { return String(CFG.dbApiBase || '').replace(/\/+$/, ''); }
  function enabled() { return !!base(); }

  async function getDb() {
    var b = base();
    if (!b) throw new Error('Shared DB not configured');
    var res = await fetch(b + '/db', { method: 'GET', headers: { 'Accept': 'application/json' } });
    var data = await res.json().catch(function(){ return null; });
    if (!res.ok) throw new Error((data && data.error) || 'DB read failed');
    return data && data.data ? data.data : { version:1, classCatalog:[], teachers:[], schedule:[], students:[] };
  }

  async function putDb(db) {
    var b = base();
    if (!b) throw new Error('Shared DB not configured');
    var res = await fetch(b + '/db', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ data: db })
    });
    var data = await res.json().catch(function(){ return null; });
    if (!res.ok) throw new Error((data && data.error) || 'DB write failed');
    return data && data.data ? data.data : db;
  }

  window.DARSLY_DB = { enabled: enabled, getDb: getDb, putDb: putDb, base: base };
})();
