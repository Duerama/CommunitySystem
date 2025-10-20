// src/pages/Agencies.tsx
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { db, auth } from "../firebase";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { onAuthStateChanged, getIdTokenResult } from "firebase/auth";
import AgencyQuickPresets from "../components/AgencyQuickPresets";
import { RELIEF_PRESET_AGENCIES, type PresetAgency } from "../constants/agencyPresets";

type Agency = {
  id?: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  notes?: string;
  community: string;
  createdAt?: any;
  updatedAt?: any;
};

const COMMUNITY = "ผังเมือง4";

type PresetValue = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  note: string;
};

export default function Agencies() {
  const [rows, setRows] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Agency | null>(null);

  // สถานะปุ่มนำเข้า/ลบ
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 🔐 อ่านบทบาทจาก Custom Claims
  const [role, setRole] = useState<"admin" | "household" | null>(null);
  const isAdmin = role === "admin";

  // ===== โหลด role ให้เสร็จก่อน ค่อย subscribe (กัน permission-denied ตอน claims ยังไม่มา) =====
  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setRole(null);
        return;
      }
      try {
        // force refresh 1 ครั้ง เผื่อเพิ่งอัปเดต claims
        const token = await getIdTokenResult(u, true);
        setRole((token.claims as any).role ?? null);
      } catch {
        setRole(null);
      }
    });
    return () => off();
  }, []);

  // ===== subscribe เฉพาะหลังรู้ role แล้ว =====
  useEffect(() => {
    // รอจนรู้ role ก่อน (role จะเป็น null ระหว่างยังไม่รู้/ไม่ได้ล็อกอิน)
    if (role === null) return;

    setLoading(true);
    const qRef = query(
      collection(db, "agencies"),
      where("community", "==", COMMUNITY),
      orderBy("createdAt", "desc")
    );
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Agency[];
        setRows(data);
        setErr(null);
        setLoading(false);
      },
      (e) => {
        setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
        setLoading(false);
      }
    );
    return () => unsub();
  }, [role]);

  const list = useMemo(() => {
    const key = q.trim().toLowerCase();
    if (!key) return rows;
    return rows.filter((a) =>
      [a.name, a.contactName, a.phone, a.email, a.notes]
        .map((x) => (x || "").toLowerCase())
        .some((s) => s.includes(key))
    );
  }, [q, rows]);

  // ===== นำเข้าหน่วยงานช่วยเหลือ (กันซ้ำด้วยชื่อ) — เฉพาะ admin =====
  async function importReliefAgencies() {
    if (!isAdmin) return; // กันเผื่อ
    if (!confirm("นำเข้าเฉพาะหน่วยงานช่วยเหลือทั้งหมด (เฉพาะที่ยังไม่มี) ?")) return;
    try {
      setImporting(true);

      const existing = new Set(rows.map((r) => (r.name || "").trim()));
      const toAdd: PresetAgency[] = RELIEF_PRESET_AGENCIES.filter(
        (p) => !existing.has(p.name.trim())
      );
      if (toAdd.length === 0) {
        alert("มีครบแล้ว");
        return;
      }

      await Promise.all(
        toAdd.map((p) => {
          const payload: any = {
            name: p.name.trim(),
            community: COMMUNITY,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          const phone = (p.phone || "").replace(/[^\d]/g, "");
          if (p.contactName?.trim()) payload.contactName = p.contactName.trim();
          if (phone) payload.phone = phone;
          if (p.email?.trim()) payload.email = p.email.trim();
          if (p.note?.trim()) payload.notes = p.note.trim();
          return addDoc(collection(db, "agencies"), payload);
        })
      );

      alert(`นำเข้าสำเร็จ ${toAdd.length} รายการ`);
    } catch (e: any) {
      console.error(e);
      alert(`นำเข้าไม่สำเร็จ: ${e?.message || e}`);
    } finally {
      setImporting(false);
    }
  }

  // ===== ลบเอกสาร — เฉพาะ admin =====
  async function handleDelete(a: Agency) {
    if (!isAdmin) return;
    if (!a.id) return;
    if (!confirm(`ลบ "${a.name}" ?`)) return;
    try {
      setDeletingId(a.id);
      await deleteDoc(doc(db, "agencies", a.id));
    } catch (e: any) {
      console.error(e);
      alert(`ลบไม่ได้: ${e?.message || e}`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">หน่วยงาน/ผู้ประสานงาน — {COMMUNITY}</h1>
        </div>
        <div className="flex gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหา ชื่อหน่วยงาน / ผู้ประสาน / เบอร์ / อีเมล"
            className="px-3 py-2 rounded-xl shadow-inner outline-none focus:ring-2 focus:ring-pink-200 w-64"
          />
          {isAdmin && (
            <>
              <button
                onClick={importReliefAgencies}
                disabled={importing}
                className="px-3 py-2 rounded-xl text-white shadow disabled:opacity-60 disabled:cursor-not-allowed bg-gradient-to-r from-sky-500 to-indigo-500"
              >
                {importing ? "⏳ กำลังนำเข้า…" : "⬇️ นำเข้าเฉพาะหน่วยงานช่วยเหลือ"}
              </button>
              <button
                onClick={() => setCreating(true)}
                className="px-3 py-2 rounded-xl text-white shadow hover:opacity-95 bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400"
              >
                ➕ เพิ่มหน่วยงาน
              </button>
            </>
          )}
        </div>
      </div>

      {loading && <div className="rounded-xl bg-white p-4 shadow text-slate-500">กำลังโหลด…</div>}
      {!!err && <div className="rounded-2xl bg-red-50 text-red-700 p-4 shadow">{err}</div>}

      {/* ตารางแบบสดใส ไล่สีสองโทน */}
      <div className="rounded-2xl bg-white shadow-lg overflow-hidden ring-1 ring-pink-100">
        <div className="h-1 bg-gradient-to-r from-pink-500 via-fuchsia-500 to-orange-400" />
        <table className="w-full text-sm">
          <thead className="bg-gradient-to-r from-rose-50 via-fuchsia-50 to-orange-50">
            <tr className="text-slate-700">
              <th className="p-3 text-left uppercase tracking-wide text-[12px]">หน่วยงาน</th>
              <th className="p-3 text-left uppercase tracking-wide text-[12px]">ผู้ประสานงาน</th>
              <th className="p-3 text-left uppercase tracking-wide text-[12px]">ติดต่อ</th>
              <th className="p-3 text-left uppercase tracking-wide text-[12px]">หมายเหตุ</th>
              {isAdmin && (
                <th className="p-3 text-right uppercase tracking-wide text-[12px]">จัดการ</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {list.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 5 : 4} className="p-6 text-center text-slate-500">
                  ยังไม่มีข้อมูล
                </td>
              </tr>
            ) : (
              list.map((a) => (
                <tr
                  key={a.id}
                  className="odd:bg-white even:bg-rose-50/30 hover:bg-gradient-to-r hover:from-rose-50 hover:via-fuchsia-50 hover:to-orange-50 transition-colors"
                >
                  <td className="p-3 font-semibold text-slate-800">{a.name}</td>
                  <td className="p-3">{a.contactName || "-"}</td>
                  <td className="p-3">
                    <div className="space-y-0.5">
                      <div className="text-slate-700">{a.phone || "-"}</div>
                      <div className="text-slate-500">{a.email || ""}</div>
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs bg-rose-50 text-rose-700">
                      {a.notes || "-"}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        <button
                          className="px-3 py-1 rounded-xl text-white shadow hover:brightness-105 bg-gradient-to-r from-amber-400 to-pink-500"
                          onClick={() => setEditing(a)}
                        >
                          แก้ไข
                        </button>
                        <button
                          className="px-3 py-1 rounded-xl text-white shadow hover:brightness-105 disabled:opacity-60 bg-gradient-to-r from-rose-500 to-red-500"
                          onClick={() => handleDelete(a)}
                          disabled={deletingId === a.id}
                        >
                          {deletingId === a.id ? "กำลังลบ…" : "ลบ"}
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* โมดัล */}
      {creating && isAdmin && (
        <AgencyModal
          title="เพิ่มหน่วยงาน"
          value={{
            name: "",
            contactName: "",
            phone: "",
            email: "",
            notes: "",
            community: COMMUNITY,
          }}
          onClose={() => setCreating(false)}
          onSave={async (form) => {
            const payload: any = {
              name: (form.name || "").trim(),
              community: COMMUNITY,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            const phone = (form.phone || "").replace(/[^\d]/g, "");
            if (form.contactName?.trim()) payload.contactName = form.contactName.trim();
            if (phone) payload.phone = phone;
            if (form.email?.trim()) payload.email = form.email.trim();
            if (form.notes?.trim()) payload.notes = form.notes.trim();

            await addDoc(collection(db, "agencies"), payload);
            setCreating(false);
          }}
        />
      )}

      {editing && isAdmin && (
        <AgencyModal
          title="แก้ไขหน่วยงาน"
          value={editing}
          onClose={() => setEditing(null)}
          onSave={async (form) => {
            if (!editing.id) return;

            const phone = (form.phone || "").replace(/[^\d]/g, "");
            const data: any = {
              name: (form.name || "").trim(),
              community: COMMUNITY,
              updatedAt: serverTimestamp(),
            };
            data.contactName = form.contactName?.trim()
              ? form.contactName.trim()
              : deleteField();
            data.phone = phone ? phone : deleteField();
            data.email = form.email?.trim() ? form.email.trim() : deleteField();
            data.notes = form.notes?.trim() ? form.notes.trim() : deleteField();

            await updateDoc(doc(db, "agencies", editing.id), data);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function AgencyModal({
  title,
  value,
  onClose,
  onSave,
}: {
  title: string;
  value: Agency;
  onClose: () => void;
  onSave: (a: Agency) => void | Promise<void>;
}) {
  const [form, setForm] = useState<Agency>({ ...value });
  const emailOk = !form.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="p-4 flex items-center justify-between shadow-sm">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="px-2">✕</button>
        </div>

        <div className="px-4 pt-2">
          <AgencyQuickPresets
            onlyRelief
            value={{
              name: form.name || "",
              contactName: form.contactName || "",
              phone: form.phone || "",
              email: form.email || "",
              note: form.notes || "",
            }}
            onChange={(v: PresetValue) =>
              setForm((f) => ({
                ...f,
                name: v.name,
                contactName: v.contactName,
                phone: v.phone?.replace(/[^\d]/g, ""),
                email: v.email,
                notes: v.note,
              }))
            }
          />
        </div>

        <div className="p-4 grid md:grid-cols-2 gap-3">
          <Field label="ชื่อหน่วยงาน" required>
            <input
              value={form.name || ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl shadow-inner px-3 py-2 outline-none focus:ring-2 focus:ring-pink-200"
            />
          </Field>

          <Field label="ผู้ประสานงาน">
            <input
              value={form.contactName || ""}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              className="w-full rounded-xl shadow-inner px-3 py-2 outline-none focus:ring-2 focus:ring-pink-200"
            />
          </Field>

          <Field label="เบอร์โทรศัพท์">
            <input
              value={form.phone || ""}
              onChange={(e) =>
                setForm({ ...form, phone: e.target.value.replace(/[^\d]/g, "") })
              }
              className="w-full rounded-xl shadow-inner px-3 py-2 outline-none focus:ring-2 focus:ring-pink-200"
              inputMode="tel"
            />
          </Field>

          <Field label="อีเมล">
            <input
              type="email"
              value={form.email || ""}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={`w-full rounded-xl shadow-inner px-3 py-2 outline-none focus:ring-2 ${
                emailOk ? "focus:ring-pink-200" : "focus:ring-red-200 border-red-300"
              }`}
            />
          </Field>

          <Field label="หมายเหตุ" span2>
            <input
              value={form.notes || ""}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl shadow-inner px-3 py-2 outline-none focus:ring-2 focus:ring-pink-200"
              placeholder="ข้อมูลเพิ่มเติม เช่น เวลาให้บริการ, ช่องทางด่วน, ฯลฯ"
            />
          </Field>
        </div>

        <div className="p-4 flex justify-end gap-2 shadow-inner">
          <button onClick={onClose} className="px-4 py-2 rounded-xl shadow">
            ยกเลิก
          </button>
          <button
            onClick={async () => {
              if (!form.name?.trim()) {
                alert("กรุณากรอกชื่อหน่วยงาน");
                return;
              }
              if (!emailOk) {
                alert("รูปแบบอีเมลไม่ถูกต้อง");
                return;
              }
              await onSave(form);
            }}
            className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:brightness-105"
          >
            บันทึก
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  span2,
  required,
}: {
  label: string;
  children: ReactNode;
  span2?: boolean;
  required?: boolean;
}) {
  return (
    <label className={`${span2 ? "md:col-span-2" : ""} space-y-1`}>
      <span className="text-xs text-slate-600">
        {label} {required && <span className="text-pink-600">*</span>}
      </span>
      {children}
    </label>
  );
}
