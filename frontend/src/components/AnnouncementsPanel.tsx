// src/components/AnnouncementsPanel.tsx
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
  updateDoc,
  where,
} from "firebase/firestore";

type Ann = {
  id: string;
  title?: string;
  body?: string;
  community: string;
  pinned?: boolean;
  createdAt?: any;
  updatedAt?: any;
};

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white rounded-2xl shadow p-4 ${className}`}>{children}</div>;
}

function toDateSafe(v: any): Date | null {
  if (!v) return null;
  if (typeof v?.toDate === "function") return v.toDate();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export default function AnnouncementsPanel({
  community,
  canManage = true, // เปลี่ยนเป็น false ถ้าต้องการบังคับส่งจากภายนอก
}: {
  community: string;
  canManage?: boolean;
}) {
  const [rows, setRows] = useState<Ann[]>([]);
  const [qText, setQText] = useState("");
  const [openAdd, setOpenAdd] = useState(false);
  const [form, setForm] = useState({ title: "", body: "" });
  const [saving, setSaving] = useState(false);

  // ===== subscribe realtime (ลบ/แก้/เพิ่ม อัปเดตทันที) =====
  useEffect(() => {
    const qRef = query(
      collection(db, "announcements"),
      where("community", "==", community),
      orderBy("pinned", "desc"),
      orderBy("createdAt", "desc")
    );

    const unsub = onSnapshot(qRef, (snap) => {
      const list = snap.docs.map((d) => {
        const v = d.data() as any;
        return {
          id: d.id,
          title: v.title ?? "",
          body: v.body ?? "",
          community: v.community ?? "",
          pinned: !!v.pinned,
          createdAt: v.createdAt,
          updatedAt: v.updatedAt,
        } as Ann;
      });
      setRows(list);
    });

    return () => unsub();
  }, [community]);

  // ===== search =====
  const filtered = useMemo(() => {
    const k = qText.trim().toLowerCase();
    if (!k) return rows;
    return rows.filter(
      (r) =>
        (r.title || "").toLowerCase().includes(k) ||
        (r.body || "").toLowerCase().includes(k)
    );
  }, [qText, rows]);

  // ===== actions =====
  async function addAnnouncement() {
    const title = form.title.trim();
    const body = form.body.trim();
    if (!title && !body) return;

    try {
      setSaving(true);
      await addDoc(collection(db, "announcements"), {
        title,
        body,
        community,
        pinned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setForm({ title: "", body: "" });
      setOpenAdd(false);
    } catch (e: any) {
      alert("บันทึกประกาศไม่สำเร็จ: " + (e?.message || e));
    } finally {
      setSaving(false);
    }
  }

  async function togglePin(r: Ann) {
    if (!canManage) return;
    // optimistic
    setRows((s) => s.map((x) => (x.id === r.id ? { ...x, pinned: !x.pinned } : x)));
    try {
      await updateDoc(doc(db, "announcements", r.id), {
        pinned: !r.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (e: any) {
      // rollback
      setRows((s) => s.map((x) => (x.id === r.id ? { ...x, pinned: r.pinned } : x)));
      alert("สลับปักหมุดไม่สำเร็จ: " + (e?.message || e));
    }
  }

  async function remove(r: Ann) {
    if (!canManage) return;
    if (!confirm("ลบประกาศนี้?")) return;

    // ✅ Optimistic UI: เอาออกจากจอทันที กันค้าง
    const prev = rows;
    setRows((s) => s.filter((x) => x.id !== r.id));

    try {
      await deleteDoc(doc(db, "announcements", r.id));
      // onSnapshot จะ sync ให้ตรงอีกชั้น
    } catch (e: any) {
      setRows(prev); // rollback
      alert("ลบประกาศไม่สำเร็จ: " + (e?.message || e));
    }
  }

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg font-semibold">📣 ประกาศชุมชน</span>
          <span className="text-xs text-slate-500">— {community}</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={qText}
            onChange={(e) => setQText(e.target.value)}
            placeholder="ค้นหาประกาศ…"
            className="px-3 py-2 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-pink-300"
          />
          {canManage && (
            <button
              type="button"
              onClick={() => setOpenAdd(true)}
              className="px-3 py-2 rounded-xl bg-pink-600 text-white shadow hover:bg-pink-700"
            >
              ➕ เพิ่มประกาศ
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-slate-500">ยังไม่มีประกาศ</div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((r) => {
            const created = toDateSafe(r.createdAt);
            return (
              <li
                key={r.id}
                className="rounded-xl border border-slate-100 p-3 hover:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {r.pinned && <span className="text-amber-600 text-sm">📌 ปักหมุด</span>}
                      <div className="font-medium">{r.title || "(ไม่มีหัวข้อ)"}</div>
                    </div>
                    <div className="text-slate-700 whitespace-pre-wrap mt-1">
                      {r.body || "-"}
                    </div>
                    {created && (
                      <div className="text-xs text-slate-400 mt-1">
                        วันที่: {created.toLocaleString()}
                      </div>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex flex-col gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePin(r);
                        }}
                        className="px-2 py-1 rounded bg-amber-100 text-amber-700 hover:bg-amber-200"
                        title="ปัก/เลิกปัก"
                      >
                        📌
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(r);
                        }}
                        className="px-2 py-1 rounded bg-red-100 text-red-700 hover:bg-red-200"
                        title="ลบ"
                      >
                        🗑️
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Modal เพิ่มประกาศ */}
      {openAdd && canManage && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-4 flex items-center justify-between shadow-sm">
              <div className="text-lg font-semibold">เพิ่มประกาศ</div>
              <button onClick={() => setOpenAdd(false)} className="px-2">
                ✕
              </button>
            </div>

            <div className="p-4 space-y-3">
              <label className="space-y-1 block">
                <span className="text-xs text-slate-600">หัวข้อ</span>
                <input
                  className="w-full rounded-xl shadow-sm p-2"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs text-slate-600">รายละเอียด</span>
                <textarea
                  rows={5}
                  className="w-full rounded-xl shadow-sm p-2"
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                />
              </label>
            </div>

            <div className="p-4 flex justify-end gap-2 shadow-inner">
              <button onClick={() => setOpenAdd(false)} className="px-4 py-2 rounded-xl shadow">
                ยกเลิก
              </button>
              <button
                onClick={addAnnouncement}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:bg-pink-700 disabled:opacity-60"
              >
                {saving ? "กำลังบันทึก..." : "บันทึก"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
