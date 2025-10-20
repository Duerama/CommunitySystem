// frontend/src/services/households.ts
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";
import type { TagCode } from "../constants/tags";

/** -------- Types (export ให้ component เอาไปใช้ได้) -------- */
export type NewHousehold = {
  houseNo: string;
  headName: string;           // โปรเจกต์คุณใช้ headName
  soi: string;
  community: string;
  // ฟิลด์เสริม (ถ้ามีใน UI แต่ไม่จำเป็นต้องส่งก็ได้)
  lat?: number | null;
  lng?: number | null;
  vulnerableTypes?: TagCode[];
};

export type NewMember = {
  fullName: string;           // โปรเจกต์คุณใช้ fullName
  gender?: string;
  birthDate?: any;            // string | Date | Timestamp
  isHead?: boolean;
  riskTags?: TagCode[];
  canSelfCare?: boolean;
};

/** -------- Service --------
 * สร้างครัวเรือน + สมาชิกแบบ atomic (batch สำหรับ members)
 * คืน householdId ที่เพิ่งสร้าง
 */
export async function addHouseholdWithMembers(
  hh: NewHousehold,
  members: NewMember[]
): Promise<string> {
  // 1) สร้างบ้าน
  const hhRef = await addDoc(collection(db, "households"), {
    houseNo: hh.houseNo,
    headName: hh.headName,
    // เขียน name เผื่อหน้าเก่าที่ยังอ่าน name จะยังใช้ได้ (compat)
    name: hh.headName,
    soi: hh.soi,
    community: hh.community,
    // ถ้าต้องการเก็บ lat/lng/vulnerableTypes ด้วยก็ตามนี้ (ไม่จำเป็นต้องมีใน type ก็ได้)
    lat: hh.lat ?? null,
    lng: hh.lng ?? null,
    vulnerableTypes: Array.isArray(hh.vulnerableTypes) ? hh.vulnerableTypes : [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const householdId = hhRef.id;

  // 2) สร้างสมาชิกทั้งหมด
  if (members?.length) {
    const batch = writeBatch(db);
    for (const m of members) {
      const memRef = doc(collection(db, "members"));
      batch.set(memRef, {
        ...m,
        householdId,
        community: hh.community,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  return householdId;
}
