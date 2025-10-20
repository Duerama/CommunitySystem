// src/components/AddHouseholdWithMembersModal.tsx
import { useState } from "react";
import { addHouseholdWithMembers } from "../services/households";
import type { NewHousehold, NewMember } from "../services/households";
import { TAGS, LABEL, PASTEL_CLASS, type TagCode } from "../constants/tags";

function chipClass() { return "px-2 py-0.5 rounded-full text-xs font-medium"; }
function toDateInputValue(v: any): string {
  if (!v) return "";
  const d = (v as any)?.toDate?.() ?? (v instanceof Date ? v : new Date(v));
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// ✅ พิกัดเริ่มต้นของแต่ละชุมชน (ปรับได้ตามจริง)
const DEFAULT_CENTER: Record<string, { lat: number; lng: number }> = {
  "ผังเมือง4": { lat: 6.5419, lng: 101.2805 },
};

// helpers
const toNumOrNull = (v: any): number | null => {
  if (v === "" || v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

type HHForm = {
  houseNo: string; name: string; soi: string; community: string;
  lat?: number | null; lng?: number | null; vulnerableTypes?: TagCode[];
};

/* ===== Picker แบบกดเลือกได้ ===== */
function MemberTagPicker({
  value, onChange,
}: { value?: TagCode[]; onChange: (v: TagCode[]) => void; }) {
  const selected = new Set(value ?? []);
  const toggle = (code: TagCode) => {
    const s = new Set(selected);
    s.has(code) ? s.delete(code) : s.add(code);
    onChange(Array.from(s) as TagCode[]);
  };
  return (
    <div className="rounded-xl ring-1 ring-slate-200 p-2 bg-white shadow-sm max-h-32 overflow-auto no-scrollbar">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
        {TAGS.map((t) => {
          const active = selected.has(t.code as TagCode);
          return (
            <label
              key={t.code}
              className={`rounded-lg px-2 py-2 flex items-center gap-2 cursor-pointer transition ${
                active ? "bg-pink-50 ring-1 ring-pink-300" : "hover:bg-slate-50"
              }`}
            >
              <input type="checkbox" checked={active} onChange={() => toggle(t.code as TagCode)} />
              <span className={`${chipClass()} ${PASTEL_CLASS[t.code] || ""}`}>⚠️ {LABEL[t.code] ?? t.code}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

/* ====== เพศ: ตัวเลือก & normalizer ====== */
const GENDER_OPTIONS = [
  { value: "", label: "- ไม่ระบุ -" },
  { value: "ชาย", label: "ชาย" },
  { value: "หญิง", label: "หญิง" },
  { value: "อื่นๆ", label: "อื่นๆ" },
  { value: "ไม่ระบุ", label: "ไม่ระบุ" },
] as const;

function normalizeGender(input?: string): string {
  const s = String(input ?? "").trim();
  if (!s) return "";
  const map: Record<string, string> = {
    male: "ชาย", m: "ชาย", ช: "ชาย",
    female: "หญิง", f: "หญิง", ญ: "หญิง",
    other: "อื่นๆ", others: "อื่นๆ",
    "ไม่ระบุ": "ไม่ระบุ", unknown: "ไม่ระบุ", unspecified: "ไม่ระบุ",
  };
  const key = s.toLowerCase?.() ?? "";
  if (map[key]) return map[key];
  if (GENDER_OPTIONS.some(o => o.value && o.value === s)) return s;
  return "อื่นๆ";
}

export default function AddHouseholdWithMembersModal({
  open, onClose, sois, community, onCreated,
}: {
  open: boolean; onClose: () => void; sois: string[]; community: string;
  onCreated?: (id: string, hhMin: { id: string; houseNo: string; name: string; soi: string }) => void;
}) {
  const center = DEFAULT_CENTER[community] ?? { lat: 6.5419, lng: 101.2805 };

  const [saving, setSaving] = useState(false);
  // ✅ ให้ฟอร์มเริ่มต้นด้วยพิกัดเริ่มต้นเลย (ผู้ใช้จึงเห็นค่าพิกัดและแก้ไขได้)
  const [hh, setHh] = useState<HHForm>({
    houseNo: "", name: "", soi: "", community,
    lat: center.lat, lng: center.lng, vulnerableTypes: [],
  });
  const [rows, setRows] = useState<NewMember[]>([{ fullName: "", isHead: true } as NewMember]);

  function toggleHHVuln(code: TagCode) {
    setHh((v) => {
      const set = new Set(v.vulnerableTypes ?? []);
      set.has(code) ? set.delete(code) : set.add(code);
      return { ...v, vulnerableTypes: Array.from(set) as TagCode[] };
    });
  }
  function updateMember(i: number, patch: Partial<NewMember>) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  function addRow() { setRows((p) => [...p, { fullName: "" } as NewMember]); }
  function removeRow(i: number) { setRows((p) => p.filter((_, idx) => idx !== i)); }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hh.houseNo.trim() || !hh.name.trim() || !hh.soi.trim()) {
      alert("กรุณากรอก บ้านเลขที่ / ชื่อหัวหน้าครัวเรือน / ซอย"); return;
    }

    // ✅ คำนวณพิกัดที่จะบันทึก: ถ้าในฟอร์มว่าง/ไม่เป็นเลข -> ใช้พิกัดเริ่มต้นของชุมชน
    const lat = toNumOrNull(hh.lat) ?? center.lat;
    const lng = toNumOrNull(hh.lng) ?? center.lng;

    // ✅ เตรียมสมาชิก: กรองแถวว่าง และ normalize gender
    const members: NewMember[] = rows
      .map((r) => ({
        ...r,
        fullName: (r as any).fullName?.trim?.() || "",
        gender: normalizeGender((r as any).gender),
      }))
      .filter((r) => (r as any).fullName) as NewMember[];

    try {
      setSaving(true);
      const payload = {
        houseNo: hh.houseNo,
        headName: hh.name, // service ฝั่งคุณใช้ headName -> name จะ sync ไปใน list หน้าอื่นแล้ว
        soi: hh.soi,
        community: hh.community,
        lat,    // ✅ บันทึก lat เสมอ (ไม่ปล่อย null)
        lng,    // ✅ บันทึก lng เสมอ (ไม่ปล่อย null)
        vulnerableTypes: hh.vulnerableTypes ?? [],
      } as NewHousehold;

      const id = await addHouseholdWithMembers(payload, members);

      onCreated?.(id, { id, houseNo: hh.houseNo, name: hh.name, soi: hh.soi });
      onClose();

      // reset ฟอร์มให้กลับไปใช้พิกัดตั้งต้นเหมือนเดิม
      setHh({ houseNo: "", name: "", soi: "", community, lat: center.lat, lng: center.lng, vulnerableTypes: [] });
      setRows([{ fullName: "", isHead: true } as NewMember]);
    } catch (err: any) {
      console.error(err); alert("บันทึกไม่สำเร็จ: " + (err?.message ?? ""));
    } finally { setSaving(false); }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50">
      {/* ทำให้ทั้งโมดัลเป็นคอลัมน์และจำกัดความสูง */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 flex items-center justify-between shadow-sm shrink-0">
          <h2 className="text-lg font-semibold">เพิ่มครัวเรือน + สมาชิก</h2>
          <button onClick={onClose} className="px-2">✕</button>
        </div>

        {/* Body: เป็นส่วนที่เลื่อน */}
        <form onSubmit={onSubmit} className="flex-1 overflow-auto p-4 space-y-6">
          {/* ข้อมูลบ้าน */}
          <div className="grid md:grid-cols-2 gap-3">
            <Field label="บ้านเลขที่ *">
              <input className="w-full rounded-xl shadow-sm p-2 border border-slate-200"
                     value={hh.houseNo} onChange={(e) => setHh({ ...hh, houseNo: e.target.value })}/>
            </Field>
            <Field label="ชื่อ/หัวหน้าครัวเรือน *">
              <input className="w-full rounded-xl shadow-sm p-2 border border-slate-200"
                     value={hh.name} onChange={(e) => setHh({ ...hh, name: e.target.value })}/>
            </Field>
            <Field label="ซอย *">
              <select className="w-full rounded-xl shadow-sm p-2 border border-slate-200 bg-white"
                      value={hh.soi} onChange={(e) => setHh({ ...hh, soi: e.target.value })}>
                <option value="">— เลือกซอย —</option>
                {sois.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="ละติจูด">
              <input className="w-full rounded-xl shadow-sm p-2 border border-slate-200" inputMode="decimal"
                     value={hh.lat ?? ""} onChange={(e) => setHh({ ...hh, lat: e.target.value ? Number(e.target.value) : null })}/>
            </Field>
            <Field label="ลองจิจูด">
              <input className="w-full rounded-xl shadow-sm p-2 border border-slate-200" inputMode="decimal"
                     value={hh.lng ?? ""} onChange={(e) => setHh({ ...hh, lng: e.target.value ? Number(e.target.value) : null })}/>
            </Field>

            {/* กลุ่มเปราะบางบ้าน */}
            <div className="md:col-span-2">
              <div className="text-xs text-slate-600 mb-2">กลุ่มเปราะบาง (ระดับ “บ้าน”)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TAGS.map((t) => {
                  const active = (hh.vulnerableTypes ?? []).includes(t.code as TagCode);
                  return (
                    <label key={t.code}
                      className={`rounded-xl p-3 flex items-center gap-2 cursor-pointer shadow-sm transition ${
                        active ? "bg-pink-50 ring-1 ring-pink-300" : "hover:bg-slate-50"}`}>
                      <input type="checkbox" checked={active} onChange={() => toggleHHVuln(t.code as TagCode)}/>
                      <span className={`${chipClass()} ${PASTEL_CLASS[t.code] || ""}`}>⚠️ {LABEL[t.code] ?? t.code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* สมาชิก */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">สมาชิกในบ้าน</h3>
              <button type="button" onClick={addRow} className="px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300">
                + เพิ่มแถว
              </button>
            </div>

            <div className="overflow-auto no-scrollbar rounded-xl ring-1 ring-slate-200 shadow-md pb-1">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="p-2 text-left">ชื่อ-สกุล</th>
                    <th className="p-2 text-left">เพศ</th>
                    <th className="p-2 text-left">วันเกิด</th>
                    <th className="p-2 text-left">หัวหน้าครัวเรือน</th>
                    <th className="p-2 text-left">กลุ่มเปราะบาง (รายบุคคล)</th>
                    <th className="p-2 text-left">ช่วยตัวเอง</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t hover:bg-slate-50 align-top">
                      <td className="p-2 min-w-[14rem]">
                        <input className="w-full rounded-lg border border-slate-200 p-1"
                               value={(r as any).fullName ?? ""}
                               onChange={(e) => updateMember(i, { fullName: e.target.value } as any)}/>
                      </td>

                      {/* ⬇️ เปลี่ยนเป็น select ให้เลือกเพศ */}
                      <td className="p-2 min-w-[8rem]">
                        <select
                          className="w-full rounded-lg border border-slate-200 p-1 bg-white"
                          value={(r as any).gender ?? ""}
                          onChange={(e) => updateMember(i, { gender: e.target.value } as any)}
                        >
                          {GENDER_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </td>

                      <td className="p-2 min-w-[11rem]">
                        <input type="date" className="w-full rounded-lg border border-slate-200 p-1"
                               value={toDateInputValue((r as any).birthDate)}
                               onChange={(e) => updateMember(i, { birthDate: e.target.value } as any)}
                               min="1900-01-01" max={new Date().toISOString().slice(0,10)}/>
                      </td>
                      <td className="p-2 text-center">
                        <input type="checkbox" checked={!!(r as any).isHead}
                               onChange={(e) => updateMember(i, { isHead: e.target.checked } as any)}/>
                      </td>
                      <td className="p-2 min-w-[22rem]">
                        <MemberTagPicker
                          value={(r as any).riskTags}
                          onChange={(list) => updateMember(i, { riskTags: list } as any)}
                        />
                      </td>
                      <td className="p-2 min-w-[9rem]">
                        <select className="w-full rounded-lg border border-slate-200 p-1"
                                value={(r as any).canSelfCare === undefined ? "" : (r as any).canSelfCare ? "1" : "0"}
                                onChange={(e) => updateMember(i, {
                                  canSelfCare: e.target.value === "" ? undefined : e.target.value === "1",
                                } as any)}>
                          <option value="">-</option>
                          <option value="1">ได้</option>
                          <option value="0">ไม่ได้</option>
                        </select>
                      </td>
                      <td className="p-2 text-right">
                        <button type="button" className="text-red-500 hover:text-red-700"
                                onClick={() => removeRow(i)} disabled={rows.length === 1}>ลบ</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs text-gray-500">* จะบันทึกเฉพาะแถวที่กรอก “ชื่อ-สกุล” แล้วเท่านั้น</p>
          </div>
        </form>

        {/* Sticky footer: ปุ่มอยู่ให้เห็นเสมอ */}
        <div className="shrink-0 sticky bottom-0 w-full bg-white/90 backdrop-blur border-t border-slate-200">
          <div className="p-3 flex justify-end gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl shadow">ยกเลิก</button>
            <button
              onClick={(e) => {
                (e.currentTarget.closest(".bg-white.rounded-2xl")!
                  .querySelector("form") as HTMLFormElement)?.requestSubmit();
              }}
              className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:bg-pink-700"
              disabled={saving}
            >
              {saving ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode; }) {
  return (
    <label className="space-y-1 block">
      <span className="text-xs text-slate-600">{label}</span>
      {children}
    </label>
  );
}
