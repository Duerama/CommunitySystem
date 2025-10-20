import * as admin from "firebase-admin";
import { onCall, HttpsError, CallableRequest } from "firebase-functions/v2/https";

admin.initializeApp();

type SetClaimsPayload = {
  uid: string;
  role: "admin" | "household" | string;
  community: string;
  householdId?: string | null;
};

/** แอดมินใช้ตั้ง claims ให้ใครก็ได้ */
export const setUserClaims = onCall(async (request: CallableRequest<SetClaimsPayload>) => {
  const { data, auth } = request;
  if (!auth) throw new HttpsError("unauthenticated", "Login required");

  const caller = await admin.auth().getUser(auth.uid);
  const callerClaims = (caller.customClaims || {}) as Record<string, any>;
  if (callerClaims.role !== "admin") {
    throw new HttpsError("permission-denied", "Admin only");
  }

  if (!data || !data.uid || !data.role || !data.community) {
    throw new HttpsError("invalid-argument", "uid, role, community are required");
  }
  const { uid, role, community } = data;
  const householdId = data.householdId ?? null;

  await admin.auth().setCustomUserClaims(uid, { role, community, householdId });

  await admin.firestore().doc(`users/${uid}`).set(
    {
      role, community, householdId,
      claimsUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return { ok: true };
});

/* -------------------------------------------------------------
   ผู้ใช้ “สมัครเอง” ใช้ตัวนี้: สร้าง users/{uid}, household, member,
   แล้วตั้ง claims ให้เป็น household ทันที (เฉพาะ uid ตัวเองเท่านั้น)
-------------------------------------------------------------- */

type FinalizeSelfSignupPayload = {
  community: string;       // เช่น "ผังเมือง4"
  headName: string;        // ชื่อหัวหน้าครัวเรือน (จากแบบฟอร์ม)
  gender?: string;         // "ชาย/หญิง/อื่นๆ/ไม่ระบุ" (optional)
  houseNo?: string;        // optional
  soi?: string;            // optional
};

export const finalizeSelfSignup = onCall(
  async (request: CallableRequest<FinalizeSelfSignupPayload>) => {
    const { auth, data } = request;
    if (!auth) throw new HttpsError("unauthenticated", "Login required");

    const uid = auth.uid;
    const email = auth.token.email || "";

    const community = (data?.community || "").trim();
    const headName  = (data?.headName  || "").trim();
    const gender    = (data?.gender    || "ไม่ระบุ").trim();
    const houseNo   = (data?.houseNo   || "").trim();
    const soi       = (data?.soi       || "").trim();

    if (!community) throw new HttpsError("invalid-argument", "community is required");
    if (!headName)  throw new HttpsError("invalid-argument", "headName is required");

    const db = admin.firestore();

    // ถ้าตั้ง claims แล้ว ห้ามเรียกซ้ำ
    const current = await admin.auth().getUser(uid);
    const existingClaims = (current.customClaims || {}) as any;
    if (existingClaims?.householdId) {
      return { ok: true, householdId: existingClaims.householdId, already: true };
    }

    // 1) สร้าง household
    const hhRef = db.collection("households").doc();
    const householdId = hhRef.id;
    const now = admin.firestore.FieldValue.serverTimestamp();

    await hhRef.set({
      houseNo,
      headName,
      soi,
      community,
      lat: null,
      lng: null,
      vulnerableTypes: [],
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });

    // 2) สร้าง member (หัวหน้าครัวเรือน)
    // โปรเจ็กต์ของคุณใช้ collection "members" แยก (ไม่ใช่ subcollection)
    await db.collection("members").doc().set({
      householdId,
      community,
      fullName: headName,
      gender,
      isHead: true,
      riskTags: [],
      canSelfCare: true,
      birthDate: null,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });

    // 3) users/{uid}
    await db.doc(`users/${uid}`).set(
      {
        email,
        displayName: headName,
        role: "household",
        community,
        householdId,
        createdAt: now,
        updatedAt: now,
      },
      { merge: true }
    );

    // 4) ตั้ง claims
    await admin.auth().setCustomUserClaims(uid, {
      role: "household",
      community,
      householdId,
    });

    // 5) สัญญาณให้ client refresh token
    await db.doc(`users/${uid}`).set(
      { claimsUpdatedAt: now },
      { merge: true }
    );

    return { ok: true, householdId };
  }
);
