// ODDLY PLUS. Cosmetic only, and switched OFF until an eligible adult has set up a payment provider.
//
// To switch on later:
//   1. Set PLUS_ENABLED to "true" and PLUS_CHECKOUT_URL to the provider's checkout page.
//   2. Set the secret PLUS_SIGNING_KEY.
//   3. Have the provider's payment webhook call makeCode() and show the buyer their code.
// A code holds only the plan and an expiry date: no name, email or player identity.
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function mac(key, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text))).slice(0, 24);
}

export function plusStatus(env) {
  const on = env.PLUS_ENABLED === 'true' && !!env.PLUS_SIGNING_KEY && !!env.PLUS_CHECKOUT_URL;
  return { enabled: on, checkout: on ? env.PLUS_CHECKOUT_URL : null, plans: ['once', 'monthly'] };
}

// plan: 'once' (never expires) or 'monthly' (expires at a time in ms)
export async function makeCode(key, plan, expires = 0) {
  const body = `${plan}.${expires.toString(36)}.${hex(crypto.getRandomValues(new Uint8Array(4)))}`;
  return `${body}.${await mac(key, body)}`;
}
export async function checkCode(key, code) {
  const [plan, exp, salt, sig] = String(code || '').trim().split('.');
  if (!sig || !['once', 'monthly'].includes(plan)) return null;
  if (await mac(key, `${plan}.${exp}.${salt}`) !== sig) return null;
  const expires = parseInt(exp, 36);
  if (plan === 'monthly' && !(expires > Date.now())) return null;
  return { plan, expires };
}
export async function redeem(env, body, json) {
  if (!plusStatus(env).enabled) return json({ error: 'not-on-sale' }, 501);
  const ok = await checkCode(env.PLUS_SIGNING_KEY, body?.code);
  return ok ? json(ok) : json({ error: 'code' }, 400);
}
