import mongoose from 'mongoose';
import dns from 'node:dns';

const isDnsError = (e) => /ENOTFOUND|EAI_AGAIN|querySrv|getaddrinfo|ESERVFAIL/i.test(e?.message || '');

/**
 * Connect to MongoDB Atlas resiliently.
 * - Uses public DNS (8.8.8.8 / 1.1.1.1) by default, because home/ISP DNS often
 *   fails to resolve Atlas shard hostnames (the `getaddrinfo ENOTFOUND ...mongodb.net`
 *   error). Disable with DISABLE_PUBLIC_DNS=true or override with DNS_SERVERS=a,b.
 * - Forces IPv4 and retries with back-off; does NOT exit the process on failure so
 *   a transient DNS/network blip doesn't take the whole API down.
 */
export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri || uri.includes('<user>')) {
    console.warn(
      '\n[DB] MONGO_URI is not configured. Set it in user-backend/.env (copy from .env.example).\n' +
        '     The API will still start, but database routes will fail until a real URI is set.\n'
    );
    return;
  }

  if (process.env.DISABLE_PUBLIC_DNS !== 'true') {
    const servers = (process.env.DNS_SERVERS || '8.8.8.8,1.1.1.1,8.8.4.4').split(',').map((s) => s.trim()).filter(Boolean);
    try { dns.setServers(servers); } catch { /* ignore */ }
  }

  mongoose.set('strictQuery', true);
  const opts = { dbName: process.env.MONGO_DB || 'asma', serverSelectionTimeoutMS: 20000, family: 4 };

  mongoose.connection.on('disconnected', () => console.warn('[DB] MongoDB disconnected — will auto-reconnect.'));
  mongoose.connection.on('reconnected', () => console.log('[DB] MongoDB reconnected.'));

  const MAX = 6;
  for (let attempt = 1; attempt <= MAX; attempt++) {
    try {
      const conn = await mongoose.connect(uri, opts);
      console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
      return;
    } catch (err) {
      console.error(`[DB] Connection attempt ${attempt}/${MAX} failed: ${err.message}`);
      if (isDnsError(err)) {
        console.warn('[DB] This looks like a DNS issue resolving the Atlas hostname. Trying public DNS / IPv4…');
        try { dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']); } catch { /* ignore */ }
      }
      if (attempt < MAX) await new Promise((r) => setTimeout(r, Math.min(2000 * attempt, 8000)));
    }
  }

  console.error(
    '\n[DB] Could not connect to MongoDB Atlas after several attempts.\n' +
      '     The API is still running, but database routes will fail until the connection recovers.\n' +
      '     Checklist: (1) Atlas → Network Access allows your IP (or 0.0.0.0/0),\n' +
      '                (2) the cluster is not paused, (3) your internet/DNS is reachable.\n'
  );
  // Keep trying in the background so the API self-heals once the network/DNS recovers.
  setTimeout(() => { connectDB().catch(() => {}); }, 30000);
}
