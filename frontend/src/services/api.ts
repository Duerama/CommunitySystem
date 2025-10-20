// src/services/api.ts
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";

export type Household = {
  id?: string;
  houseNo?: string;
  name?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  vulnerableTypes?: string[];
  createdAt?: any;
  updatedAt?: any;
};

const col = collection(db, "households");

export const api = {
  // 📌 ดึง households ทั้งหมด
  listHouseholds: async (): Promise<{ ok: boolean; data: Household[] }> => {
    const snap = await getDocs(col);
    const data = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Household, "id">),
    }));
    return { ok: true, data };
  },

  // 📌 สร้าง household ใหม่
  createHousehold: async (
    payload: Partial<Household>
  ): Promise<{ ok: boolean; id: string; data: Household }> => {
    const docRef = await addDoc(col, {
      ...payload,
      lat: payload.lat ? Number(payload.lat) : null,
      lng: payload.lng ? Number(payload.lng) : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const data: Household = { id: docRef.id, ...payload };
    return { ok: true, id: docRef.id, data };
  },

  // 📌 อัปเดต household (ใช้ PUT)
  updateHousehold: async (
    id: string,
    payload: Partial<Household>
  ): Promise<{ ok: boolean }> => {
    const ref = doc(db, "households", id);
    await updateDoc(ref, {
      ...payload,
      lat: payload.lat ? Number(payload.lat) : null,
      lng: payload.lng ? Number(payload.lng) : null,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  },

  // 📌 ลบ household
  deleteHousehold: async (id: string): Promise<{ ok: boolean }> => {
    const ref = doc(db, "households", id);
    await deleteDoc(ref);
    return { ok: true };
  },

  // 📌 ดึง household เดียว
  getHousehold: async (
    id: string
  ): Promise<{ ok: boolean; data: Household | null }> => {
    const ref = doc(db, "households", id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, data: null };
    return { ok: true, data: { id: snap.id, ...(snap.data() as Household) } };
  },

  // 📌 อัปเดต vulnerableTypes เท่านั้น (ใช้ PATCH)
  patchVulnerableTypes: async (
    id: string,
    vulnerableTypes: string[]
  ): Promise<{ ok: boolean }> => {
    const ref = doc(db, "households", id);
    await updateDoc(ref, {
      vulnerableTypes,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  },
};
