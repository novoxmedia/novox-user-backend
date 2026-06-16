import 'dotenv/config';
import mongoose from 'mongoose';
await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB || 'asma' });
const users = await mongoose.connection.db.collection('users')
  .find({}, { projection: { name: 1, email: 1, plan: 1, planStatus: 1, planRenewsAt: 1, role: 1 } })
  .sort({ createdAt: -1 }).limit(20).toArray();
console.log('users:', users.length);
for (const u of users) console.log(`- ${u.email} | role=${u.role} | plan=${u.plan} | status=${u.planStatus} | renews=${u.planRenewsAt || '-'}`);
const counts = {
  campaigns: await mongoose.connection.db.collection('campaigns').countDocuments(),
  posts: await mongoose.connection.db.collection('posts').countDocuments(),
};
console.log('collection counts:', counts);
await mongoose.connection.close();
process.exit(0);
