// src/pages/Assistances.tsx
import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import type { DocumentData } from "firebase/firestore";

// ใช้ claims (role/community/householdId)
import useClaims from "../hooks/useClaims";

// ตัวเลือกร่วม
import {
  ASSISTANCE_TYPES,
  PROVIDER_SUGGESTIONS,
} from "../constants/options";

type Assistance = {
  id?: string;
  householdId: string;
  assistanceType: string;
  details?: string;

  // อ้างอิงหน่วยงาน
  agencyId?: string | null;
  agencyName?: string | null;

  // ข้อมูลเก่าที่อาจมี
  providedBy?: string;

  createdAt?: any;      // serverTimestamp()
  community?: string;
};

type Household = {
  id: string;
  houseNo?: string;
  name?: string;
  address?: string;
  community?: string;
};

type Agency = {
  id: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  type?: string;       // หน่วยงานรัฐ, เอกชน, อสม., อปท. ฯลฯ
  community?: string;
};

export default function Assistances() {
  const { role, community } = useClaims();
  const isAdmin = role === "admin";

  const [rows, setRows] = useState<Assistance[]>([]);
  const [loading, setLoading] = useState(true);

  const [hh, setHh] = useState<Household[]>([]);
  const [hhLoading, setHhLoading] = useState(true);

  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [agLoading, setAgLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [form, setForm] = useState<Assistance>({
    householdId: "",
    assistanceType: "",
    details: "",
    agencyId: "",
    agencyName: "",
  });

  /* ========== LOAD: Households (เฉพาะชุมชน) ========== */
  useEffect(() => {
    if (!community) return;
    const hhRef = collection(db, "households");
    const qRef = query(
      hhRef,
      where("community", "==", community),
      orderBy("updatedAt", "desc")
    );
    return onSnapshot(
      qRef,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) })) as Household[];
        setHh(data);
        setHhLoading(false);
      },
      () => setHhLoading(false)
    );
  }, [community]);

  /* ========== LOAD: Agencies (เฉพาะชุมชน) ========== */
  useEffect(() => {
    if (!community) return;
    const aRef = collection(db, "agencies");
    const qRef = query(aRef, where("community", "==", community), orderBy("name", "asc"));
    return onSnapshot(
      qRef,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) })) as Agency[];
        setAgencies(data);
        setAgLoading(false);
      },
      () => setAgLoading(false)
    );
  }, [community]);

  /* ========== LOAD: Assistances (เฉพาะชุมชน) ========== */
  useEffect(() => {
    if (!community) return;
    setLoading(true);
    const asRef = collection(db, "assistances");
    const qRef = query(
      asRef,
      where("community", "==", community),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      qRef,
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) })) as Assistance[];
        setRows(data);
        setLoading(false);
      },
      () => setLoading(false)
    );
  }, [community]);

  const hhMap = useMemo(() => {
    const m = new Map<string, Household>();
    hh.forEach((x) => m.set(x.id, x));
    return m;
  }, [hh]);

  const agMap = useMemo(() => {
    const m = new Map<string, Agency>();
    agencies.forEach((x) => m.set(x.id, x));
    return m;
  }, [agencies]);

  async function save() {
    if (!isAdmin) {
      alert("เฉพาะผู้ดูแลเท่านั้นที่บันทึกได้");
      return;
    }
    if (!community) {
      alert("ยังไม่ได้ระบุชุมชน");
      return;
    }
    if (!form.householdId || !form.assistanceType) {
      alert("กรุณาเลือกบ้าน/ครัวเรือน และประเภทความช่วยเหลือ");
      return;
    }

    try {
      setSaving(true);

      // ถ้าเลือกหน่วยงานจากดรอปดาวน์ → เติม agencyName อัตโนมัติ
      let agencyId = form.agencyId || "";
      let agencyName = form.agencyName || "";
      if (agencyId && agencyId !== "__custom__" && !agencyName) {
        agencyName = agMap.get(agencyId)?.name || "";
      }
      if (agencyId === "__custom__") {
        agencyId = ""; // ไม่ผูก agencyId เมื่อพิมพ์เอง
      }

      const payload: Assistance = {
        householdId: form.householdId,
        assistanceType: form.assistanceType,
        details: (form.details || "").trim() || undefined,
        agencyId: agencyId || null,
        agencyName: (agencyName || "").trim() || null,
        community,
        createdAt: serverTimestamp(),
      };

      await addDoc(collection(db, "assistances"), payload);

      // reset ฟอร์ม
      setOpen(false);
      setForm({
        householdId: "",
        assistanceType: "",
        details: "",
        agencyId: "",
        agencyName: "",
      });
    } catch (e: any) {
      console.error(e);
      alert(`บันทึกไม่สำเร็จ: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id?: string) {
    if (!isAdmin) {
      alert("เฉพาะผู้ดูแลเท่านั้นที่ลบได้");
      return;
    }
    if (!id) return;
    if (!confirm("ลบรายการความช่วยเหลือนี้?")) return;
    try {
      setDeletingId(id);
      await deleteDoc(doc(db, "assistances", id));
    } catch (e: any) {
      console.error(e);
      alert(`ลบไม่ได้: ${e?.message || e}`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">
          📦 บันทึกความช่วยเหลือ — {community || "-"}
        </h1>
        {isAdmin && (
          <button
            onClick={() => setOpen(true)}
            className="px-3 py-2 rounded-xl text-white bg-pink-600 shadow hover:brightness-105"
          >
            ➕ เพิ่มรายการ
          </button>
        )}
      </div>

      {/* ตาราง */}
      <div className="rounded-2xl bg-white shadow-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 text-left">บ้าน/หัวหน้าครัวเรือน</th>
              <th className="p-3 text-left">ประเภท</th>
              <th className="p-3 text-left">รายละเอียด</th>
              <th className="p-3 text-left">หน่วยงาน</th>
              <th className="p-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr><td colSpan={5} className="p-6 text-center">กำลังโหลด…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">ยังไม่มีรายการ</td></tr>
            ) : (
              rows.map((r) => {
                const h = hhMap.get(r.householdId);
                const agencyLabel =
                  r.agencyName ||
                  (r.agencyId ? agMap.get(r.agencyId || "")?.name : "") ||
                  r.providedBy || "-";
                return (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="p-3">
                      {h ? (
                        <>
                          <div className="font-semibold">{h.houseNo || "-"}</div>
                          <div className="text-xs text-slate-500">{h.name || h.address || "-"}</div>
                        </>
                      ) : (
                        <span className="text-slate-500">ไม่พบข้อมูลครัวเรือน</span>
                      )}
                    </td>
                    <td className="p-3">{r.assistanceType || "-"}</td>
                    <td className="p-3">{r.details || "-"}</td>
                    <td className="p-3">{agencyLabel}</td>
                    <td className="p-3">
                      <div className="flex justify-end">
                        {isAdmin ? (
                          <button
                            onClick={() => remove(r.id)}
                            disabled={deletingId === r.id}
                            className="px-3 py-1 rounded-xl bg-red-500 text-white shadow hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            {deletingId === r.id ? "กำลังลบ…" : "ลบ"}
                          </button>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* โมดัลเพิ่มข้อมูล */}
      {open && isAdmin && (
        <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="px-4 py-3 shadow-sm flex items-center justify-between">
              <div className="font-semibold">เพิ่มรายการความช่วยเหลือ</div>
              <button onClick={() => setOpen(false)} className="px-2">✕</button>
            </div>

            <div className="p-4 grid gap-3">
              {/* ครัวเรือน */}
              <label className="space-y-1">
                <span className="text-xs text-slate-600">ครัวเรือน</span>
                <select
                  value={form.householdId}
                  onChange={(e) => setForm((f) => ({ ...f, householdId: e.target.value }))}
                  className="w-full rounded-xl p-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                >
                  <option value="">— เลือกบ้าน/หัวหน้าครัวเรือน —</option>
                  {hhLoading ? (
                    <option disabled>กำลังโหลด…</option>
                  ) : (
                    hh.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.houseNo || "-"} — {h.name || h.address || "-"}
                      </option>
                    ))
                  )}
                </select>
              </label>

              {/* ประเภทความช่วยเหลือ */}
              <label className="space-y-1">
                <span className="text-xs text-slate-600">ประเภทความช่วยเหลือ</span>
                <select
                  value={form.assistanceType}
                  onChange={(e) => setForm((f) => ({ ...f, assistanceType: e.target.value }))}
                  className="w-full rounded-xl p-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                >
                  <option value="">— เลือกประเภท —</option>
                  {ASSISTANCE_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>

              {/* หน่วยงาน/ผู้ประสานงาน */}
              <label className="space-y-1">
                <span className="text-xs text-slate-600">หน่วยงาน/ผู้ประสานงาน</span>
                <select
                  value={form.agencyId || ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      agencyId: e.target.value,
                      agencyName: "",
                    }))
                  }
                  className="w-full rounded-xl p-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                >
                  <option value="">— เลือกจากหน่วยงาน —</option>
                  {agLoading ? (
                    <option disabled>กำลังโหลด…</option>
                  ) : (
                    agencies.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} {a.type ? `(${a.type})` : ""}
                      </option>
                    ))
                  )}
                  <option value="__custom__">พิมพ์ชื่อเอง…</option>
                </select>

                {(form.agencyId === "__custom__" || !form.agencyId) && (
                  <>
                    <input
                      list="provider-suggest-list"
                      value={form.agencyName || ""}
                      onChange={(e) => setForm((f) => ({ ...f, agencyName: e.target.value }))}
                      placeholder="เช่น อบต.ผังเมือง4 / รพ.สต. ผังเมือง / มูลนิธิกู้ภัย"
                      className="w-full rounded-xl p-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200 mt-2"
                    />
                    <datalist id="provider-suggest-list">
                      {PROVIDER_SUGGESTIONS.map((p) => (
                        <option key={p} value={p} />
                      ))}
                    </datalist>
                  </>
                )}
              </label>

              {/* รายละเอียดสิ่งของ/บริการ */}
              <label className="space-y-1">
                <span className="text-xs text-slate-600">รายละเอียด</span>
                <input
                  list="assist-type-list"
                  value={form.details || ""}
                  onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))}
                  className="w-full rounded-xl p-2 shadow-inner outline-none focus:ring-2 focus:ring-pink-200"
                  placeholder="เช่น ถุงยังชีพ 2 ชุด / น้ำดื่ม 5 แพ็ค / ซ่อมไฟฟ้า"
                />
                <datalist id="assist-type-list">
                  {ASSISTANCE_TYPES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className="px-4 py-3 flex justify-end gap-2 shadow-inner">
              <button onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl shadow">
                ยกเลิก
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {saving ? "กำลังบันทึก…" : "บันทึก"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
