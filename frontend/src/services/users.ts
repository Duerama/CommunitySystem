// src/services/users.ts
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

/**
 * สร้าง/อัปเดตเอกสารผู้ใช้ใน Firestore: users/{uid}
 * ใช้ตอนสมัครครั้งแรก หรือแอดมิน backfill ผู้ใช้ที่มีอยู่แล้ว
 */
export async function ensureUserDoc({
  uid,
  email,
  displayName,
  role = "household",
  community,
  householdId = null,
}: {
  uid: string;
  email: string;
  displayName?: string;
  role?: "admin" | "household";
  community: string;              // เช่น "ผังเมือง4"
  householdId?: string | null;
}) {
  await setDoc(
    doc(db, "users", uid),
    {
      email,
      displayName: displayName ?? "",
      role,
      community,
      householdId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }               // เผื่อเรียกซ้ำ: จะอัปเดตเฉพาะฟิลด์ที่ให้มา
  );
}
