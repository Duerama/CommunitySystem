// server/firebase.js
const path = require('path');
const admin = require('firebase-admin');

// อ่าน path จาก env ถ้าไม่เจอ fallback ไป service-account.json ใน project root
const saPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account.json';

let serviceAccount;
try {
  // ใช้ path.resolve เพื่อชี้ absolute path
  const abs = path.resolve(process.cwd(), saPath);
  serviceAccount = require(abs);

  console.log('[firebase] ใช้ service account จาก:', abs);
} catch (e) {
  console.error('[firebase] โหลด service account ไม่สำเร็จ:', saPath);
  console.error('[firebase] Error:', e.message);
  throw new Error('❌ ไม่พบ service-account.json หรือ path ไม่ถูกต้อง');
}

// init firebase-admin แค่ครั้งเดียว
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  console.log('[firebase] Firebase Admin initialized');
}

const db = admin.firestore();

module.exports = { admin, db };
