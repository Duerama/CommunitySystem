// functions/src/index.ts
import * as admin from "firebase-admin";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";

admin.initializeApp();

/**
 * ตั้ง custom claims ให้ผู้ใช้ใหม่ ตามข้อมูลใน users/{uid}
 * เรียกอัตโนมัติเมื่อมีการสร้างเอกสาร users/{uid}
 */
export const setClaimsOnUserCreate = onDocumentCreated("users/{uid}", async (event) => {
  const snap = event.data;
  if (!snap) return;
  const uid = event.params.uid as string;

  const role = (snap.data().role ?? "household") as string;
  const community = (snap.data().community ?? "") as string;
  const householdId = (snap.data().householdId ?? null) as string | null;

  await admin.auth().setCustomUserClaims(uid, { role, community, householdId });
  await admin.auth().revokeRefreshTokens(uid); // บังคับรีเฟรช token รอบถัดไป
  console.log("✅ set claims (create):", uid, { role, community, householdId });
});

/**
 * อัปเดต claims เมื่อ fields สำคัญถูกแก้ไข
 */
export const setClaimsOnUserUpdate = onDocumentUpdated("users/{uid}", async (event) => {
  const before = event.data?.before?.data();
  const after = event.data?.after?.data();
  if (!before || !after) return;

  const uid = event.params.uid as string;
  const changed =
    before.role !== after.role ||
    before.community !== after.community ||
    before.householdId !== after.householdId;

  if (!changed) return;

  const role = (after.role ?? "household") as string;
  const community = (after.community ?? "") as string;
  const householdId = (after.householdId ?? null) as string | null;

  await admin.auth().setCustomUserClaims(uid, { role, community, householdId });
  await admin.auth().revokeRefreshTokens(uid);
  console.log("🔄 set claims (update):", uid, { role, community, householdId });
});
