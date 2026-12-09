/* WFC Claims inbox: the admin actions for Flow's admin page (#/admin in Flow). Already added to the inbox's Code.gs (checked against its own claude action).

   Set up (done once):
   1. Project settings > Script properties: add ADMIN_CODE (the code Flow's admin page asks for; use a long phrase for real use).
   2. Paste the function below at the end of Code.gs.
   3. In route_, add to `known`:   adminStatus: admin_, adminSetClaudeKey: admin_, adminSetLimit: admin_
      and to OPEN_ACTIONS:         adminStatus: 1, adminSetClaudeKey: 1, adminSetLimit: 1      (admin_ checks ADMIN_CODE itself; they are POST only)
   4. Deploy > Manage deployments > Edit (pencil) > New version > Deploy. The address stays the same.

   Flow sends { action, code, ... }; every action first checks `code` against ADMIN_CODE. Five wrong codes lock the admin actions for 15 minutes.
   Uses the inbox's own properties: CLAUDE_KEY, CLAUDE_DAILY_CAP, CLAUDE_MODEL, and the CLAUDE_DAY counter ("yyyy-mm-dd:n"). */

function admin_(b) {
  var cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties();
  if (Number(cache.get('admin-fails') || 0) >= 5) throw fail_('Too many wrong codes. Try again in 15 minutes.', 429);
  var want = props.getProperty('ADMIN_CODE');
  if (!want || String(b.code || '') !== want) {
    cache.put('admin-fails', String(Number(cache.get('admin-fails') || 0) + 1), 15 * 60);
    Utilities.sleep(1500);
    throw fail_('Wrong admin code.', 401);
  }
  cache.remove('admin-fails');
  if (b.action === 'adminSetClaudeKey') {
    var key = String(b.key || '').trim();
    if (!/^sk-ant-[\w-]{20,}$/.test(key)) throw fail_('That does not look like a Claude key (it starts with sk-ant-).');
    var r = UrlFetchApp.fetch(CLAUDE_URL, {
      method: 'post', muteHttpExceptions: true, contentType: 'application/json',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ model: props.getProperty('CLAUDE_MODEL') || CLAUDE_MODEL, max_tokens: 8, messages: [{ role: 'user', content: 'Reply with OK.' }] })
    });
    if (r.getResponseCode() !== 200) throw fail_('Claude did not accept that key (HTTP ' + r.getResponseCode() + '). It was not saved.');
    props.setProperty('CLAUDE_KEY', key);            // only saved after it worked
  } else if (b.action === 'adminSetLimit') {
    var n = Math.floor(Number(b.limit));
    if (!(n > 0 && n < 100000)) throw fail_('Enter a number of calls a day.');
    props.setProperty('CLAUDE_DAILY_CAP', String(n));
  }
  var k = props.getProperty('CLAUDE_KEY') || '', day = String(props.getProperty('CLAUDE_DAY') || '').split(':');
  return {
    ok: true,
    claude: {
      set: !!k, last4: k ? k.slice(-4) : '',
      model: props.getProperty('CLAUDE_MODEL') || CLAUDE_MODEL,
      limit: parseInt(props.getProperty('CLAUDE_DAILY_CAP'), 10) || CLAUDE_DAILY_CAP,
      usedToday: day[0] === new Date().toISOString().slice(0, 10) ? (parseInt(day[1], 10) || 0) : 0
    }
  };
}
