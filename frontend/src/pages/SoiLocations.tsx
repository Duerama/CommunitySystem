// src/pages/SoiLocations.tsx
import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import {
  doc,
  onSnapshot,
  setDoc,
  getDoc,
} from "firebase/firestore";

type SoiLoc = { lat?: number; lng?: number };

const COMMUNITY = "ผังเมือง4";

export default function SoiLocations() {
  const cfgRef = doc(db, "configs", COMMUNITY);

  const [sois, setSois] = useState<string[]>([]);
  const [locs, setLocs] = useState<Record<string, SoiLoc>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // โหลดรายชื่อซอย + พิกัดเดิม
  useEffect(() => {
    const unsub = onSnapshot(
      cfgRef,
      (snap) => {
        const data = snap.data() || {};
        const list = Array.isArray(data.sois) ? (data.sois as any[]).map(String) : [];
        const soiLocations = (data.soiLocations || {}) as Record<string, SoiLoc>;

        setSois(list);
        setLocs(soiLocations);
        setErr(null);
        setLoading(false);
      },
      (e) => {
        setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // helper: set ค่าใน state
  const setOne = (soi: string, key: "lat" | "lng", value: string) => {
    const num = value.trim() === "" ? undefined : Number(value);
    setLocs((prev) => ({
      ...prev,
      [soi]: { ...(prev[soi] || {}), [key]: Number.isFinite(num!) ? num : undefined },
    }));
  };

  // ใช้พิกัดจาก browser
  const useHere = (soi: string) => {
    if (!("geolocation" in navigator)) {
      alert("เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด (Geolocation).");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocs((prev) => ({
          ...prev,
          [soi]: { lat: round6(latitude), lng: round6(longitude) },
        }));
      },
      (e) => alert(`ดึงพิกัดไม่สำเร็จ: ${e.message}`)
    );
  };

  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

  // บันทึกทั้งหมด (merge)
  const saveAll = async () => {
    try {
      setSaving(true);
      // ป้องกัน doc ยังไม่สร้าง
      const snap = await getDoc(cfgRef);
      if (!snap.exists()) {
        await setDoc(cfgRef, { community: COMMUNITY }, { merge: true });
      }
      await setDoc(
        cfgRef,
        { soiLocations: locs },
        { merge: true }
      );
      setSaving(false);
      alert("บันทึกพิกัดสำเร็จ");
    } catch (e: any) {
      setSaving(false);
      alert(`บันทึกไม่สำเร็จ: ${e?.message || e}`);
    }
  };

  // ตรวจว่ากรอกครบ (optional)
  const allFilled = useMemo(() => {
    if (sois.length === 0) return false;
    return sois.every((s) => {
      const v = locs[s];
      return v && Number.isFinite(v.lat ?? NaN) && Number.isFinite(v.lng ?? NaN);
    });
  }, [sois, locs]);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">กำหนดพิกัดซอย — {COMMUNITY}</h1>
        <button
          onClick={saveAll}
          disabled={saving}
          className={`px-4 py-2 rounded-xl text-white shadow ${
            saving ? "bg-slate-400" : "bg-pink-600 hover:bg-pink-700"
          }`}
        >
          {saving ? "กำลังบันทึก…" : "บันทึกทั้งหมด"}
        </button>
      </div>

      {loading && <div>กำลังโหลด…</div>}
      {!!err && <div className="text-red-600">{err}</div>}

      {!loading && (
        <div className="rounded-2xl overflow-hidden shadow bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-2 text-left w-12">#</th>
                <th className="p-2 text-left">ชื่อซอย</th>
                <th className="p-2 text-left w-40">Latitude</th>
                <th className="p-2 text-left w-40">Longitude</th>
                <th className="p-2 text-left w-40">ดึงพิกัด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sois.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500">
                    ยังไม่มีรายการซอยใน configs/{COMMUNITY}.sois
                  </td>
                </tr>
              ) : (
                sois.map((s, idx) => {
                  const v = locs[s] || {};
                  return (
                    <tr key={s} className="hover:bg-slate-50">
                      <td className="p-2">{idx + 1}</td>
                      <td className="p-2">{s}</td>
                      <td className="p-2">
                        <input
                          className="w-full rounded-xl shadow-sm p-2 focus:outline-none focus:ring-2 focus:ring-pink-300"
                          inputMode="decimal"
                          placeholder="เช่น 6.5475"
                          value={v.lat ?? ""}
                          onChange={(e) => setOne(s, "lat", e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          className="w-full rounded-xl shadow-sm p-2 focus:outline-none focus:ring-2 focus:ring-pink-300"
                          inputMode="decimal"
                          placeholder="เช่น 101.2965"
                          value={v.lng ?? ""}
                          onChange={(e) => setOne(s, "lng", e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <button
                          onClick={() => useHere(s)}
                          className="px-3 py-2 rounded-xl bg-sky-600 text-white shadow hover:bg-sky-700"
                        >
                          ใช้พิกัดตรงนี้
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="text-xs text-slate-600">
        เคล็ดลับ: เปิดแผนที่มือถือไปยังปากซอย → ยืนให้ใกล้จุดนั้น → กด “ใช้พิกัดตรงนี้”
        (ระบบจะปัดทศนิยม 6 หลัก)
      </div>

      <div className="text-sm">
        สถานะกรอกครบทุกซอย:{" "}
        <span className={allFilled ? "text-green-700 font-semibold" : "text-slate-500"}>
          {allFilled ? "ครบแล้ว" : "ยังไม่ครบ"}
        </span>
      </div>
    </div>
  );
}
