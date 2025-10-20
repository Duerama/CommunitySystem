// src/pages/SignupMembers.tsx
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { addDoc, collection, doc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { TAGS, LABEL } from "../constants/tags";

const GRAD = "bg-gradient-to-r from-pink-500 via-pink-500 to-orange-500";

type Row = {
  fullName: string;
  gender: "" | "ชาย" | "หญิง" | "ไม่ระบุ";
  birthDate: string; // yyyy-mm-dd
  canSelfCare?: "" | "ได้" | "ไม่ได้";
  riskTags: string[]; // code ของ TAGS
};

export default function SignupMembers() {
  const nav = useNavigate();
  const { hid = "" } = useParams(); // householdId
  const loc = useLocation() as any;
  const community: string = loc?.state?.community || "";

  const [houseInfo, setHouseInfo] = useState<{ houseNo?: string; headName?: string; soi?: string } | null>(null);
  const [rows, setRows] = useState<Row[]>([
    { fullName: "", gender: "ไม่ระบุ", birthDate: "", canSelfCare: "", riskTags: [] },
  ]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // โหลดข้อมูลบ้าน (โชว์หัวบ้าน/บ้านเลขที่/ซอย)
  useEffect(() => {
    async function load() {
      if (!hid) return;
      const snap = await getDoc(doc(db, "households", hid));
      if (snap.exists()) {
        const v: any = snap.data();
        setHouseInfo({ houseNo: v.houseNo, headName: v.headName ?? v.name, soi: v.soi });
      }
    }
    load();
  }, [hid]);

  const head = useMemo(() => {
    const u = auth.currentUser;
    return { uid: u?.uid || "" };
  }, []);

  function updateRow(i: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addRow() {
    setRows((prev) => [...prev, { fullName: "", gender: "ไม่ระบุ", birthDate: "", canSelfCare: "", riskTags: [] }]);
  }
  function removeRow(i: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== i));
  }
  function toggleTag(i: number, code: string, checked: boolean) {
    setRows((prev) =>
      prev.map((r, idx) =>
        idx !== i
          ? r
          : {
              ...r,
              riskTags: checked ? Array.from(new Set([...(r.riskTags || []), code])) : (r.riskTags || []).filter((x) => x !== code),
            }
      )
    );
  }

  async function onSave() {
    if (!hid || !head.uid) {
      setErr("ไม่พบข้อมูลผู้ใช้หรือครัวเรือน");
      return;
    }
    // คัดเฉพาะแถวที่กรอกชื่อ
    const payloads = rows
      .map((r) => ({ ...r, fullName: r.fullName.trim() }))
      .filter((r) => r.fullName);

    if (payloads.length === 0) {
      // ถ้าไม่ได้กรอกใครเลย ไปหน้าครัวเรือนได้เลย
      nav("/households");
      return;
    }

    setSaving(true);
    setErr(null);
    try {
      const batchCreates = payloads.map((r) =>
        addDoc(collection(db, "members"), {
          fullName: r.fullName,
          gender: r.gender,
          birthDate: r.birthDate ? new Date(r.birthDate) : null,
          isHead: false,
          community,
          householdId: hid,
          canSelfCare:
            r.canSelfCare === "ได้" ? true : r.canSelfCare === "ไม่ได้" ? false : null,
          riskTags: Array.isArray(r.riskTags) ? r.riskTags : [],
          createdAt: serverTimestamp(),
          createdBy: head.uid,
        })
      );
      await Promise.all(batchCreates);
      nav("/households");
    } catch (e: any) {
      setErr(e?.message ?? "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7eff5]">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white/60 backdrop-blur shadow-md">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center gap-3">
          <div className={`h-9 w-9 rounded-full ${GRAD} shadow-md`} />
          <div className="text-xl font-bold tracking-wide text-gray-800">
            เพิ่มสมาชิกในบ้าน
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="relative rounded-2xl bg-white shadow-xl overflow-hidden">
          <div className={`px-6 py-4 ${GRAD} text-white`}>
            <div className="font-semibold">
              บ้านเลขที่ {houseInfo?.houseNo ?? "-"} {houseInfo?.soi ? `— ซอย ${houseInfo.soi}` : ""} <br />
              หัวหน้าครัวเรือน: {houseInfo?.headName ?? "-"}
            </div>
          </div>

          <div className="p-6 md:p-8 space-y-4">
            <p className="text-slate-600">
              เติมสมาชิกคนอื่น ๆ ในบ้าน (ยกเว้นหัวหน้าครัวเรือนซึ่งถูกสร้างแล้ว) — สามารถข้ามไปก่อนได้
            </p>

            {rows.map((r, i) => (
              <div key={i} className="rounded-xl border bg-white/70 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-medium text-slate-700">สมาชิก #{i + 1}</div>
                  <button
                    onClick={() => removeRow(i)}
                    className="text-red-600 text-sm hover:underline disabled:opacity-50"
                    disabled={rows.length === 1 && !r.fullName}
                  >
                    ลบแถว
                  </button>
                </div>

                <div className="grid md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-sm text-gray-600">ชื่อ-สกุล *</span>
                    <input
                      value={r.fullName}
                      onChange={(e) => updateRow(i, { fullName: e.target.value })}
                      className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm focus:ring-2 focus:ring-pink-300"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-sm text-gray-600">เพศ</span>
                    <select
                      value={r.gender}
                      onChange={(e) => updateRow(i, { gender: e.target.value as Row["gender"] })}
                      className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm"
                    >
                      <option>ไม่ระบุ</option>
                      <option>ชาย</option>
                      <option>หญิง</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-sm text-gray-600">วันเกิด</span>
                    <input
                      type="date"
                      value={r.birthDate}
                      onChange={(e) => updateRow(i, { birthDate: e.target.value })}
                      className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm"
                    />
                  </label>
                </div>

                <div className="grid md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-sm text-gray-600">ช่วยเหลือตัวเอง</span>
                    <select
                      value={r.canSelfCare || ""}
                      onChange={(e) => updateRow(i, { canSelfCare: e.target.value as Row["canSelfCare"] })}
                      className="w-full rounded-xl bg-white px-4 py-2.5 outline-none shadow-sm"
                    >
                      <option value="">-</option>
                      <option value="ได้">ได้</option>
                      <option value="ไม่ได้">ไม่ได้</option>
                    </select>
                  </label>

                  <div className="md:col-span-2 space-y-1">
                    <div className="text-sm text-gray-600">กลุ่มเปราะบาง (รายบุคคล)</div>
                    <div className="flex flex-wrap gap-2">
                      {TAGS.map((t) => (
                        <label key={t.code} className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-slate-50 border">
                          <input
                            type="checkbox"
                            checked={r.riskTags?.includes(t.code)}
                            onChange={(e) => toggleTag(i, t.code, e.target.checked)}
                          />
                          <span className="text-xs">{LABEL[t.code] ?? t.code}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="flex items-center gap-3">
              <button onClick={addRow} type="button" className="px-4 py-2 rounded-xl bg-slate-100 shadow">
                + เพิ่มแถว
              </button>
              <div className="flex-1" />
              <button
                onClick={() => nav("/households")}
                type="button"
                className="px-4 py-2 rounded-xl bg-white shadow"
              >
                ข้ามไปก่อน
              </button>
              <button
                onClick={onSave}
                disabled={saving}
                className={`px-6 py-2.5 rounded-xl text-white font-medium shadow-md ${GRAD} hover:brightness-105 disabled:opacity-60`}
              >
                {saving ? "กำลังบันทึก…" : "บันทึกสมาชิก"}
              </button>
            </div>

            {err && <div className="text-red-600 text-sm">{err}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
