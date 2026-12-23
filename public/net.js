// Talks to the ODDLY server. Every call may fail, and the game carries on without it.
export const net = { offUntil: 0, plus: { enabled: false } };
export async function call(path, { method = 'GET', body, ms = 4000, headers } = {}) {
  if (Date.now() < net.offUntil) return null;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const res = await fetch('/api/' + path, { method, signal: stop.signal, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('no server');
    const data = await res.json();
    return res.ok ? data : { error: data.error || 'error', status: res.status };
  } catch {
    net.offUntil = Date.now() + 20000;
    return null;
  } finally { clearTimeout(timer); }
}
