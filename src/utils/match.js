/** Match an incoming message against a user's active auto-reply rules. */
export function matchRule(rules, message) {
  const msg = String(message || '').trim().toLowerCase();
  for (const r of rules) {
    if (!r.active || r.isFallback) continue;
    for (const kw of r.keywords || []) {
      const k = String(kw).toLowerCase();
      if (!k) continue;
      const hit = r.matchType === 'exact' ? msg === k : r.matchType === 'starts' ? msg.startsWith(k) : msg.includes(k);
      if (hit) return r;
    }
  }
  return rules.find((r) => r.active && r.isFallback) || null;
}

export const DEFAULT_REPLY = "Thanks for your message! 🙌 Our team will get back to you shortly.";
