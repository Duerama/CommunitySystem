// src/tracking/ActivityModel.ts
import type { Activity } from "../types/activity";
import { db } from "../firebase";
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";

/**
 * ดึงข้อมูลกิจกรรมทั้งหมดของชุมชน
 */
export async function getActivities(community: string) {
  const q = query(
    collection(db, "activities"),
    where("community", "==", community),
    orderBy("occurredAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Activity) }));
}

/**
 * เพิ่มกิจกรรมใหม่
 */
export async function addActivity(data: Omit<Activity, "id" | "createdAt">) {
  await addDoc(collection(db, "activities"), {
    ...data,
    createdAt: serverTimestamp(),
  });
}
