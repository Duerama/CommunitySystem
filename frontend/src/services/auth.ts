import { createUserWithEmailAndPassword } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "../firebase";
import { ensureUserDoc } from "./users";

export async function adminCreateUserAndSetClaims({
  email, password, displayName, role, community, householdId = null,
}: {
  email: string;
  password: string;
  displayName?: string;
  role: "admin" | "household";
  community: string;
  householdId?: string | null;
}) {
  // ต้องให้ 'แอดมิน' ล็อกอินก่อน แล้วกดสร้างผู้ใช้
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const uid = cred.user.uid;

  // 1) สร้าง/อัปเดต users/{uid}
  await ensureUserDoc({ uid, email, displayName, role, community, householdId });

  // 2) เรียก Cloud Function ตั้ง custom claims
  const setUserClaims = httpsCallable(functions, "setUserClaims");
  await setUserClaims({ uid, role, community, householdId });

  return uid;
}
