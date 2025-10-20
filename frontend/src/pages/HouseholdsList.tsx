// src/pages/HouseholdsList.tsx
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { db, auth } from "../firebase";
import {
  collection,
  onSnapshot,
  deleteDoc,
  updateDoc,
  doc as fsDoc,
  query,
  orderBy,
  serverTimestamp,
  where,
  Timestamp,
  getDocs,
  addDoc,
} from "firebase/firestore";
import type { DocumentData, Unsubscribe } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

import { TAGS, LABEL, PASTEL_CLASS, type TagCode } from "../constants/tags";
import AddHouseholdWithMembersModal from "../components/AddHouseholdWithMembersModal";
import useClaims from "../hooks/useClaims";

// ✅ รายชื่อซอยคงที่ (fallback)
const PM4_SOIS = [
  "ดีเย๊าะ","ธงไชย","นารายณ์","บานา","สืบจิตต์","สุครีพ","รักใจ","มัจฉานุ","2","ปะจูรง","หมอมัย",
  "ซ.6 ","ซ.8","ซ.10","ซ.12","ซ.14","ซ.16ประจักษ์1","ซ.16ประจักษ์2","ประสานมิตร","ตรีชฎา","แสนสุข",
];

// ค่า community เริ่มต้นในหน้า (UI ใช้โชว์/fallback เท่านั้น)
const COMMUNITY = "ผังเมือง4";

/* ---------- พิกัด default + ตัวช่วยเดาพิกัด ---------- */
const COMMUNITY_CENTER: Record<string, { lat: number; lng: number }> = {
  "ผังเมือง4": { lat: 6.5419, lng: 101.2805 },
};

const SOI_SEED: Record<string, { lat: number; lng: number }> = {
  "ดีเย๊าะ": { lat: 6.528576, lng: 101.283457 },
  "ธงไชย": { lat: 6.529185, lng: 101.283802 },
  "นารายณ์": { lat: 6.52895, lng: 101.283616 },
  "บานา": { lat: 6.529376, lng: 101.283873 },
  "สืบจิตต์": { lat: 6.530824, lng: 101.284662 },
  "สุครีพ": { lat: 6.533342, lng: 101.289141 },
  "รักใจ": { lat: 6.530389, lng: 101.284393 },
  "มัจฉานุ": { lat: 6.529889, lng: 101.284168 },
  "ซ.2": { lat: 6.534795, lng: 101.284789 },
  "ปะจูรง": { lat: 6.531577, lng: 101.285577 },
  "หมอมัย": { lat: 6.537768, lng: 101.287774 },
  "ซ.6 ": { lat: 6.534116, lng: 101.286942 },
  "ซ.8": { lat: 6.535662, lng: 101.286969 },
  "ซ.10": { lat: 6.536776, lng: 101.287438 },
  "ซ.12": { lat: 6.537751, lng: 101.2878 },
  "ซ.14": { lat: 6.538321, lng: 101.287854 },
  "ซ.16ประจักษ์1": { lat: 6.538897, lng: 101.288489 },
  "ซ.16ประจักษ์2": { lat: 6.539968, lng: 101.2889 },
  "รวมทอง": { lat: 6.53891, lng: 101.291469 },
  "ประสานมิตร": { lat: 6.551999, lng: 101.276829 },
  "ตรีชฎา": { lat: 6.530117, lng: 101.284132 },
  "แสนสุข": { lat: 6.529688, lng: 101.283937 },
};

function suggestLatLng(
  community: string,
  soi: string,
  lat: number | null | undefined,
  lng: number | null | undefined
) {
  const center = COMMUNITY_CENTER[community] ?? { lat: 6.5419, lng: 101.2805 };
  const seed = SOI_SEED[(soi || "").trim()] ?? { lat: 0, lng: 0 };
  const safeLat = lat ?? center.lat + seed.lat;
  const safeLng = lng ?? center.lng + seed.lng;
  return { lat: safeLat, lng: safeLng };
}

/* ---------- types ---------- */
type Household = {
  id?: string;
  houseNo?: string;
  name?: string;
  soi?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  vulnerableTypes?: TagCode[];
  community?: string;
  createdAt?: any;
  updatedAt?: any;
};

type Member = {
  id: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  gender?: string;
  birthDate?: any; // Timestamp | Date | string
  isHead?: boolean;
  householdId: string;
  community?: string;
  riskTags?: TagCode[];
  canSelfCare?: boolean;
  pregnancy?: { dueDate?: any } | null;
};

/* ---------- helpers ---------- */
const toNumOrNull = (v: any): number | null => {
  if (v === "" || v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function normalizeTags(raw: any): TagCode[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: TagCode[] = [];
  for (const t of arr) {
    if (!t) continue;
    const s = String(t).trim();
    if (s === "patient") {
      out.push("bedridden");
      continue;
    }
    if (s === "lowIncome") {
      out.push("lowIncome");
      continue;
    }
    if (TAGS.some((x) => x.code === s)) out.push(s as TagCode);
  }
  return Array.from(new Set(out));
}

function chipClass() {
  return "px-2 py-0.5 rounded-full text-xs font-medium";
}

function toDateInputValue(v: any): string {
  if (!v) return "";
  const d =
    v instanceof Date
      ? v
      : typeof v?.toDate === "function"
      ? v.toDate()
      : new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toDateSafe(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v?.toDate === "function") return v.toDate();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
function calcAge(birthDate: any): number | null {
  const d = toDateSafe(birthDate);
  if (!d) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age < 0 ? 0 : age;
}

/* ========================================================= */
export default function HouseholdsList() {
  const [rows, setRows] = useState<Household[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");

  // ✅ สิทธิ์ผู้ใช้จาก Custom Claims (local state)
  const [role, setRole] = useState<"admin" | "household" | null>(null);
  const [myHouseholdId, setMyHouseholdId] = useState<string | null>(null);
  const [myCommunity, setMyCommunity] = useState<string | null>(null);
  const isAdmin = role === "admin";
  const isHead = role === "household";

  // ✅ ใช้โมดัล “บ้าน+สมาชิก”
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Household | null>(null);

  // 👉 โมดัลสมาชิก
  const [membersOpen, setMembersOpen] = useState(false);
  const [membersHH, setMembersHH] = useState<Household | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [canEditMembers, setCanEditMembers] = useState(false);
  const membersUnsubRef = useRef<Unsubscribe | null>(null);

  // 👉 โมดัลแก้ไขสมาชิก
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  // ✅ รายการซอยจาก configs/{COMMUNITY}
  const [soiOptions, setSoiOptions] = useState<string[]>(PM4_SOIS);
  useEffect(() => {
    const cfgRef = fsDoc(db, "configs", COMMUNITY);
    const unsub = onSnapshot(
      cfgRef,
      (snap) => {
        const data = snap.data() as any;
        const arr = Array.isArray(data?.sois)
          ? data.sois.map((s: any) => String(s)).filter(Boolean)
          : [];
        setSoiOptions(arr.length ? arr : PM4_SOIS);
      },
      (e) => {
        console.warn("configs read error:", e?.code, e?.message);
        setSoiOptions(PM4_SOIS);
      }
    );
    return () => unsub();
  }, []);

  // 🔐 โหลด claims (แปลงลง state ใช้กับ subscription)
  useEffect(() => {
    const off = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setRole(null);
        setMyHouseholdId(null);
        setMyCommunity(null);
        return;
      }
      const token = await u.getIdTokenResult(true);
      const claims = token.claims as any;
      setRole((claims.role as any) ?? null);
      setMyHouseholdId((claims.householdId as any) ?? null);
      setMyCommunity((claims.community as any) ?? null); // "ผังเมือง4" จาก claims
    });
    return () => off();
  }, []);

  // 🔄 subscribe households — แยกตามสิทธิ์ (สำคัญ!)
  useEffect(() => {
    // รอให้รู้บทบาทก่อน
    if (role === null) return;

    setLoading(true);
    setErr(null);
    let unsub: Unsubscribe | null = null;

    function subAdmin() {
      const comm = (myCommunity || COMMUNITY)?.trim();
      if (!comm) {
        setRows([]);
        setLoading(false);
        return;
      }

      // เผื่อเอกสารบางชุดใช้ไทย/โค้ดปนกัน → ใช้ where in
      const commSet = Array.from(
        new Set(
          [comm, "pm4", "ผังเมือง4"].filter(Boolean).map((s) => String(s).trim())
        )
      );

      const qRef =
        commSet.length > 1
          ? query(
              collection(db, "households"),
              where("community", "in", commSet.slice(0, 10)), // in ≤ 10 ค่า
              orderBy("updatedAt", "desc")
            )
          : query(
              collection(db, "households"),
              where("community", "==", commSet[0]),
              orderBy("updatedAt", "desc")
            );

      unsub = onSnapshot(
        qRef,
        (snap) => {
          const data = snap.docs.map((d) => {
            const v = d.data() as DocumentData;
            return {
              id: d.id,
              houseNo: v.houseNo ?? "",
              name: v.headName ?? v.name ?? "",
              soi: v.soi ?? "",
              address: v.address ?? "",
              lat: v.lat ?? null,
              lng: v.lng ?? null,
              vulnerableTypes: normalizeTags(v.vulnerableTypes),
              community: v.community,
              createdAt: v.createdAt,
              updatedAt: v.updatedAt,
            } as Household;
          });
          setRows(data);
          setLoading(false);
        },
        (e: any) => {
          console.error("households(query) err:", e.code, e.message);
          setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
          setLoading(false);
        }
      );
    }

    function subOwner(hid: string) {
      if (!hid) {
        setRows([]);
        setLoading(false);
        return;
      }
      const ref = fsDoc(db, "households", hid);
      unsub = onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) {
            setRows([]);
            setLoading(false);
            return;
          }
          const v = snap.data() as DocumentData;
          setRows([
            {
              id: snap.id,
              houseNo: v.houseNo ?? "",
              name: v.headName ?? v.name ?? "",
              soi: v.soi ?? "",
              address: v.address ?? "",
              lat: v.lat ?? null,
              lng: v.lng ?? null,
              vulnerableTypes: normalizeTags(v.vulnerableTypes),
              community: v.community,
              createdAt: v.createdAt,
              updatedAt: v.updatedAt,
            },
          ]);
          setLoading(false);
        },
        (e: any) => {
          console.error("households(doc) err:", e.code, e.message);
          setErr(e.message || "โหลดข้อมูลไม่สำเร็จ");
          setLoading(false);
        }
      );
    }

    if (isAdmin) subAdmin();
    else subOwner(myHouseholdId || "");

    return () => {
      try {
        unsub && unsub();
      } catch {}
      if (membersUnsubRef.current) {
        membersUnsubRef.current();
        membersUnsubRef.current = null;
      }
    };
  }, [role, isAdmin, myHouseholdId, myCommunity]);

  // (ตอนนี้ rows ถูกจำกัดตั้งแต่ subscribe แล้ว ฟิลเตอร์ซ้ำก็ไม่เป็นไร)
  const baseRows = useMemo(() => {
    if (isAdmin) return rows;
    if (myHouseholdId) return rows.filter((r) => r.id === myHouseholdId);
    return [];
  }, [rows, isAdmin, myHouseholdId]);

  const filtered = useMemo(() => {
    const key = q.trim().toLowerCase();
    if (!key) return baseRows;
    return baseRows.filter(
      (r) =>
        (r.houseNo || "").toLowerCase().includes(key) ||
        (r.name || "").toLowerCase().includes(key) ||
        (r.soi || "").toLowerCase().includes(key) ||
        (r.address || "").toLowerCase().includes(key)
    );
  }, [q, baseRows]);

  /* ---------- เปิดโมดัลสมาชิก ---------- */
  async function openMembersModal(hh: Household) {
    if (membersUnsubRef.current) {
      membersUnsubRef.current();
      membersUnsubRef.current = null;
    }

    // 🚫 ผู้ใช้ทั่วไปเข้าถึงได้เฉพาะบ้านของตัวเอง
    if (!isAdmin && myHouseholdId && hh.id && myHouseholdId !== hh.id) {
      alert("เข้าถึงได้เฉพาะบ้านของคุณ");
      return;
    }

    setMembers([]);
    setMembersHH(hh);
    setMembersOpen(true);

    // ✅ สิทธิ์แก้ไขสมาชิก:
    const canEdit =
      isAdmin ||
      (isHead && myHouseholdId && hh.id && myHouseholdId === hh.id);
    setCanEditMembers(!!canEdit);

    const hid = (hh.id ?? "").trim();
    if (!hid) return;

    try {
      const refPrimary = query(
        collection(db, "members"),
        where("householdId", "==", hid)
      );
      membersUnsubRef.current = onSnapshot(
        refPrimary,
        async (snap) => {
          const list = snap.docs
            .map((d) => {
              const v: any = d.data();
              const ms =
                v?.createdAt?.toMillis?.() ?? (v?.createdAt ? Date.parse(v.createdAt) : 0);
              return {
                id: d.id,
                fullName:
                  (v.fullName ?? `${v.firstName ?? ""} ${v.lastName ?? ""}`).trim(),
                firstName: v.firstName ?? "",
                lastName: v.lastName ?? "",
                gender: v.gender ?? "",
                birthDate: v.birthDate,
                isHead: !!v.isHead,
                householdId: String(v.householdId ?? "").trim(),
                community: v.community,
                riskTags: Array.isArray(v.riskTags)
                  ? v.riskTags.map((x: any) => String(x) as TagCode)
                  : [],
                canSelfCare: v.canSelfCare === true,
                pregnancy: v.pregnancy ?? null,
                _createdAtMs: Number.isFinite(ms) ? ms : 0,
              } as Member & { _createdAtMs: number };
            })
            .sort(
              (a, b) =>
                Number(b.isHead) - Number(a.isHead) ||
                b._createdAtMs - a._createdAtMs
            )
            .map(({ _createdAtMs, ...rest }) => rest as Member);

          setMembers(list);
          if (snap.size === 0) await fetchMembersByHouseholdIdOnce(hid);
        },
        async (e: any) => {
          console.error("members realtime err:", e.code, e.message);
          await fetchMembersByHouseholdIdOnce(hid);
        }
      );
    } catch (e: any) {
      console.error("members subscribe err:", e.code, e.message);
      await fetchMembersByHouseholdIdOnce(hid);
    }
  }

  async function fetchMembersByHouseholdIdOnce(hid: string) {
    try {
      const q1 = query(collection(db, "members"), where("householdId", "==", hid));
      const s1 = await getDocs(q1);
      if (s1.size > 0) {
        const list = s1.docs
          .map((d) => {
            const v: any = d.data();
            const ms =
              v?.createdAt?.toMillis?.() ?? (v?.createdAt ? Date.parse(v.createdAt) : 0);
            return {
              id: d.id,
              fullName:
                (v.fullName ?? `${v.firstName ?? ""} ${v.lastName ?? ""}`).trim(),
              firstName: v.firstName ?? "",
              lastName: v.lastName ?? "",
              gender: v.gender ?? "",
              birthDate: v.birthDate,
              isHead: !!v.isHead,
              householdId: String(v.householdId ?? "").trim(),
              community: v.community,
              riskTags: Array.isArray(v.riskTags)
                ? v.riskTags.map((x: any) => String(x) as TagCode)
                : [],
              canSelfCare: v.canSelfCare === true,
              pregnancy: v.pregnancy ?? null,
              _createdAtMs: Number.isFinite(ms) ? ms : 0,
            } as Member & { _createdAtMs: number };
          })
          .sort(
            (a, b) =>
              Number(b.isHead) - Number(a.isHead) ||
              b._createdAtMs - a._createdAtMs
          )
          .map(({ _createdAtMs, ...rest }) => rest as Member);

        setMembers(list);
        return;
      }
    } catch (e: any) {
      console.error("members get by householdId err:", e.code, e.message);
    }

    // fallback: ดึงตาม community แล้วกรองด้วย householdId
    try {
      const comm = (myCommunity || COMMUNITY)?.trim();
      const cand = Array.from(new Set([comm, "pm4", "ผังเมือง4"].filter(Boolean)));
      const q2 = query(collection(db, "members"), where("community", "==", cand[0]));
      const s2 = await getDocs(q2);
      const list = s2.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .filter((v) => String(v.householdId ?? "").trim() === hid)
        .map((v: any) => ({
          id: v.id,
          fullName:
            (v.fullName ?? `${v.firstName ?? ""} ${v.lastName ?? ""}`).trim(),
          firstName: v.firstName ?? "",
          lastName: v.lastName ?? "",
          gender: v.gender ?? "",
          birthDate: v.birthDate,
          isHead: !!v.isHead,
          householdId: String(v.householdId ?? "").trim(),
          community: v.community,
          riskTags: Array.isArray(v.riskTags)
            ? v.riskTags.map((x: any) => String(x) as TagCode)
            : [],
          canSelfCare: v.canSelfCare === true,
          pregnancy: v.pregnancy ?? null,
        })) as Member[];

      setMembers(list);
    } catch (e: any) {
      console.error("members fallback by community err:", e.code, e.message);
      setMembers([]);
    }
  }

  function closeMembersModal() {
    setMembersOpen(false);
    setMembersHH(null);
    setMembers([]);
    setCanEditMembers(false);
    if (membersUnsubRef.current) {
      membersUnsubRef.current();
      membersUnsubRef.current = null;
    }
  }

  // ⛔️ ถ้า claims ยังไม่โหลด (role === null) ให้บอกสถานะชัดเจน
  if (role === null) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-bold">รายการครัวเรือน</h1>
        <div className="mt-2 text-slate-600">
          กำลังตรวจสอบสิทธิ์ผู้ใช้… หากค้างนานให้ลองออกจากระบบแล้วเข้าสู่ระบบใหม่
          หรือแจ้งผู้ดูแลเพื่อกำหนดสิทธิ์ (Custom Claims)
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      {/* ✅ ส่วนหัวของหน้า */}
      <div className="flex justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold">รายการครัวเรือน</h1>
          {!isAdmin && myHouseholdId && (
            <span className="text-xs px-3 py-1 rounded-full bg-gradient-to-r from-rose-50 via-fuchsia-50 to-orange-50 text-slate-600 ring-1 ring-pink-100">
              โหมดผู้ใช้: บ้านของฉัน
            </span>
          )}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder="ค้นหา บ้านเลขที่ / ชื่อ / ซอย"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white shadow-inner focus:outline-none focus:ring-2 focus:ring-pink-300"
          />
          {isAdmin && (
            <button
              onClick={() => setCreating(true)}
              className="px-3 py-2 rounded-xl text-white shadow hover:brightness-105 bg-gradient-to-r from-pink-600 to-orange-500"
            >
              ➕ เพิ่มครัวเรือน
            </button>
          )}
        </div>
      </div>

      {loading && <div>กำลังโหลด…</div>}
      {!!err && <div className="text-red-600">{err}</div>}

      <div className="overflow-x-auto">
        <div className="rounded-2xl bg-white shadow-lg ring-1 ring-pink-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gradient-to-r from-rose-50 via-fuchsia-50 to-orange-50 text-slate-700">
              <tr>
                <th className="p-2 text-left">ลำดับ</th>
                <th className="p-2 text-left">บ้านเลขที่</th>
                <th className="p-2 text-left">ชื่อ-นามสกุล/หัวหน้าครัวเรือน</th>
                <th className="p-2 text-left">ซอย</th>
                <th className="p-2 text-left">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((r, idx) => (
                <tr
                  key={r.id}
                  className="odd:bg-white even:bg-rose-50/30 hover:bg-gradient-to-r hover:from-rose-50 hover:via-fuchsia-50 hover:to-orange-50 transition-colors"
                >
                  <td className="p-2">{idx + 1}</td>
                  <td className="p-2">{r.houseNo || "-"}</td>
                  <td className="p-2">{(r.name ?? "").trim() || "-"}</td>
                  <td className="p-2">{r.soi || "-"}</td>
                  <td className="p-2 flex gap-2">
                    <button
                      className="px-2 py-1 rounded-xl text-white shadow hover:brightness-105 bg-gradient-to-r from-pink-600 to-orange-500"
                      onClick={() => openMembersModal(r)}
                    >
                      👥 สมาชิก
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          className="px-2 py-1 rounded bg-yellow-400 text-white shadow"
                          onClick={() => setEditing(r)}
                        >
                          ✏️ แก้ไข
                        </button>
                        <button
                          className="px-2 py-1 rounded bg-red-500 text-white shadow"
                          onClick={async () => {
                            if (!r.id) return;
                            if (confirm("ลบครัวเรือนนี้?")) {
                              try {
                                await deleteDoc(fsDoc(db, "households", r.id));
                              } catch (e: any) {
                                alert(e?.message || "ลบไม่สำเร็จ");
                              }
                            }
                          }}
                        >
                          🗑️ ลบ
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* โมดัล: เพิ่ม (บ้าน+สมาชิก) — โผล่เฉพาะแอดมินที่กดปุ่ม */}
      {creating && isAdmin && (
        <AddHouseholdWithMembersModal
          open={creating}
          onClose={() => setCreating(false)}
          sois={soiOptions}
          community={myCommunity || COMMUNITY}
          onCreated={(id, hhMin) => {
            openMembersModal({
              id,
              houseNo: hhMin.houseNo,
              name: hhMin.name,
              soi: hhMin.soi,
            });
          }}
        />
      )}

      {/* โมดัล: แก้ไขบ้าน — ปุ่มเข้าถึงมีเฉพาะแอดมินอยู่แล้ว */}
      {editing && isAdmin && (
        <HouseholdModal
          title="แก้ไขครัวเรือน"
          sois={soiOptions}
          value={editing}
          onClose={() => setEditing(null)}
          onManageMembers={() => openMembersModal(editing as Household)}
          onSave={async (form) => {
            if (!editing.id) return;

            const latNum = toNumOrNull(form.lat);
            const lngNum = toNumOrNull(form.lng);

            const { lat, lng } = suggestLatLng(
              myCommunity || COMMUNITY,
              form.soi || "",
              latNum,
              lngNum
            );

            try {
              await updateDoc(fsDoc(db, "households", editing.id), {
                houseNo: (form.houseNo || "").trim(),
                name: (form.name || "").trim(),
                headName: (form.name || "").trim(),
                soi: (form.soi || "").trim(),
                lat,
                lng,
                vulnerableTypes: normalizeTags(form.vulnerableTypes),
                community: myCommunity || COMMUNITY, // เขียนให้ตรง claims/rules
                updatedAt: serverTimestamp(),
              });
              setEditing(null);
            } catch (e: any) {
              alert(e?.message || "บันทึกไม่สำเร็จ");
            }
          }}
        />
      )}

      {/* โมดัล: สมาชิก */}
      {membersOpen && membersHH && (
        <MembersModal
          household={membersHH}
          rows={members}
          canEdit={canEditMembers}
          onEdit={(m) => setEditingMember(m)}
          onClose={closeMembersModal}
        />
      )}

      {/* โมดัล: แก้ไขสมาชิก */}
      {editingMember && (
        <EditMemberModal
          member={editingMember}
          onClose={() => setEditingMember(null)}
        />
      )}
    </div>
  );
}

/* =========================================================
   Members Modal (แสดง riskTags + canSelfCare) + ปุ่ม "แก้ไข/ลบ"
   + ฟอร์ม "เพิ่มสมาชิกใหม่" (เฉพาะเจ้าบ้าน/แอดมิน)
   ========================================================= */
function MembersModal({
  household,
  rows,
  onClose,
  onEdit,
  canEdit,
}: {
  household: Household;
  rows: Member[];
  onClose: () => void;
  onEdit: (m: Member) => void;
  canEdit: boolean;
}) {
  const count = rows.length;

  // ✅ อ่าน claims เพื่อใช้ community/householdId/role ให้ผ่าน rules
  const claims = useClaims();
  const role = (claims as any)?.role;
  const isAdmin = role === "admin";
  const myHouseholdId = (claims as any)?.householdId || null;
  const communityFromClaims = (claims as any)?.community || COMMUNITY;

  // ⬇️ state สำหรับเพิ่มสมาชิกใหม่
  const [savingNew, setSavingNew] = useState(false);
  const [nmFullName, setNmFullName] = useState("");
  const [nmGender, setNmGender] = useState("");
  const [nmBirth, setNmBirth] = useState(""); // yyyy-mm-dd
  const [nmSelfCare, setNmSelfCare] = useState<"" | "yes" | "no">("");

  // 🗑️ ลบสมาชิก (กันลบหัวหน้าครัวเรือน)
  async function handleDeleteMember(m: Member) {
    if (!canEdit) return;
    if (m.isHead) {
      alert("ไม่สามารถลบหัวหน้าครัวเรือนได้");
      return;
    }
    if (!m?.id) return;

    // ผู้ใช้ทั่วไปลบได้เฉพาะบ้านตัวเอง
    if (!isAdmin) {
      if (!myHouseholdId || myHouseholdId !== household?.id) {
        alert("คุณไม่มีสิทธิ์ลบสมาชิกของบ้านนี้");
        return;
      }
    }

    const ok = confirm(`ยืนยันลบสมาชิก: ${m.fullName || "—"} ?`);
    if (!ok) return;

    try {
      await deleteDoc(fsDoc(db, "members", m.id));
    } catch (e: any) {
      alert(e?.message || "ลบไม่สำเร็จ");
    }
  }

  // บันทึกสมาชิกใหม่
  async function addMemberQuick() {
    // ป้องกันสิทธิ์: แอดมินได้, หัวหน้าครัวเรือนได้เฉพาะบ้านตัวเอง
    if (!isAdmin) {
      if (!myHouseholdId || myHouseholdId !== household?.id) {
        alert("คุณไม่มีสิทธิ์เพิ่มสมาชิกให้บ้านนี้");
        return;
      }
    }
    if (!household?.id) return alert("ไม่พบ householdId");
    const name = nmFullName.trim();
    if (!name) return alert("กรุณากรอกชื่อ-สกุล");

    try {
      setSavingNew(true);
      await addDoc(collection(db, "members"), {
        fullName: name,
        gender: nmGender || "",
        birthDate: nmBirth ? Timestamp.fromDate(new Date(nmBirth)) : null,
        isHead: false,
        // 🔒 ใช้ค่าจาก claims เสมอ เพื่อให้ผ่าน security rules
        householdId: isAdmin ? household.id : (myHouseholdId as string),
        community: communityFromClaims,
        riskTags: [],
        canSelfCare:
          nmSelfCare === "yes" ? true : nmSelfCare === "no" ? false : null,
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid || null,
      });

      // เคลียร์ฟอร์ม
      setNmFullName("");
      setNmGender("");
      setNmBirth("");
      setNmSelfCare("");
    } catch (e: any) {
      alert(e?.message || "บันทึกไม่สำเร็จ");
    } finally {
      setSavingNew(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden">
        <div className="p-4 flex items-center justify-between shadow-sm">
          <div className="font-semibold">
            👥 สมาชิก — {household.houseNo || "-"}
            {household.name ? ` — ${household.name}` : ""}
            {household.soi ? ` — ซอย ${household.soi}` : ""}
            {household.id ? (
              <span className="ml-2 text-xs text-slate-400">id {household.id}</span>
            ) : null}
            <span className="ml-3 text-xs bg-slate-100 px-2 py-0.5 rounded-full">
              {count} คน
            </span>
          </div>
          <button onClick={onClose} className="px-2">✕</button>
        </div>

        <div className="p-4">
          <div className="rounded-2xl overflow-hidden shadow">
            <table className="w-full text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">#</th>
                  <th className="p-2 text-left">ชื่อ-สกุล</th>
                  <th className="p-2 text-left">อายุ</th>
                  <th className="p-2 text-left">สถานะ</th>
                  <th className="p-2 text-left">กลุ่มเปราะบาง</th>
                  <th className="p-2 text-left">ช่วยเหลือตัวเอง</th>
                  <th className="p-2 text-left">จัดการ</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-4 text-center text-slate-500">
                      ยังไม่มีข้อมูลสมาชิกในบ้านนี้
                    </td>
                  </tr>
                ) : (
                  rows.map((m, idx) => {
                    const age = calcAge(m.birthDate);
                    const riskList: TagCode[] = Array.isArray(m.riskTags)
                      ? (m.riskTags as TagCode[]).filter(Boolean)
                      : [];
                    const displayName =
                      m.fullName?.trim() ||
                      [m.firstName, m.lastName].filter(Boolean).join(" ") ||
                      "-";

                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="p-2">{idx + 1}</td>
                        <td className="p-2 font-medium text-slate-800">
                          {displayName}
                        </td>
                        <td className="p-2">
                          {age != null ? `${age} ปี` : "-"}
                        </td>
                        <td className="p-2">
                          {m.isHead ? "หัวหน้าครัวเรือน" : "สมาชิก"}
                        </td>

                        <td className="p-2">
                          {riskList.length === 0 ? (
                            <span className="text-slate-400">-</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {riskList.map((code: TagCode) => (
                                <span
                                  key={code}
                                  className={`${chipClass()} ${
                                    PASTEL_CLASS[code] || ""
                                  }`}
                                  title={code}
                                >
                                  ⚠️ {LABEL[code] ?? code}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="p-2">
                          {m.canSelfCare === true
                            ? "ได้"
                            : m.canSelfCare === false
                            ? "ไม่ได้"
                            : "-"}
                        </td>

                        <td className="p-2 flex gap-2">
                          <Link
                            to={`/members/${m.id}`}
                            onClick={onClose}
                            className="px-2 py-1 rounded bg-indigo-500 text-white shadow hover:bg-indigo-600"
                          >
                            🔎 ดูรายบุคคล
                          </Link>
                          {canEdit && (
                            <>
                              <button
                                className="px-2 py-1 rounded bg-amber-500 text-white shadow hover:bg-amber-600"
                                onClick={() => onEdit(m)}
                              >
                                ✏️ แก้ไข
                              </button>
                              <button
                                className="px-2 py-1 rounded bg-red-500 text-white shadow hover:bg-red-600"
                                onClick={() => handleDeleteMember(m)}
                              >
                                🗑️ ลบ
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ✅ ฟอร์ม “เพิ่มสมาชิกใหม่” — โชว์เฉพาะเจ้าบ้าน/แอดมิน */}
          {canEdit && (
            <div className="mt-4 border-t pt-4">
              <div className="font-semibold mb-2">เพิ่มสมาชิกใหม่ในบ้านนี้</div>
              <div className="grid md:grid-cols-2 gap-3">
                <Field label="ชื่อ-สกุล *">
                  <input
                    value={nmFullName}
                    onChange={(e) => setNmFullName(e.target.value)}
                    placeholder="เช่น สมชาย ใจดี"
                    className="w-full rounded-xl px-3 py-2 bg-white shadow-sm outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </Field>
                <Field label="เพศ">
                  <select
                    value={nmGender}
                    onChange={(e) => setNmGender(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 bg-white shadow-sm outline-none focus:ring-2 focus:ring-pink-200"
                  >
                    <option value="">- ไม่ระบุ -</option>
                    <option value="ชาย">ชาย</option>
                    <option value="หญิง">หญิง</option>
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </Field>
                <Field label="วันเกิด">
                  <input
                    type="date"
                    value={nmBirth}
                    onChange={(e) => setNmBirth(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 bg-white shadow-sm outline-none focus:ring-2 focus:ring-pink-200"
                  />
                </Field>
                <Field label="ช่วยเหลือตัวเอง">
                  <select
                    value={nmSelfCare}
                    onChange={(e) => setNmSelfCare(e.target.value as any)}
                    className="w-full rounded-xl px-3 py-2 bg-white shadow-sm outline-none focus:ring-2 focus:ring-pink-200"
                  >
                    <option value="">-</option>
                    <option value="yes">ได้</option>
                    <option value="no">ไม่ได้</option>
                  </select>
                </Field>
              </div>

              <div className="pt-2">
                <button
                  onClick={addMemberQuick}
                  disabled={savingNew}
                  className="px-4 py-2 rounded-xl text-white bg-gradient-to-r from-pink-600 to-orange-500 shadow hover:brightness-105 disabled:opacity-60"
                >
                  {savingNew ? "กำลังบันทึก…" : "บันทึกสมาชิกใหม่"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 flex justify-end gap-2 shadow-inner">
          <button onClick={onClose} className="px-4 py-2 rounded-xl shadow">
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   Household Modal (ใช้สำหรับ “แก้ไขบ้าน” เท่านั้น)
   ========================================================= */
function HouseholdModal({
  title,
  value,
  onClose,
  onSave,
  sois,
  onManageMembers,
}: {
  title: string;
  value: Household;
  onClose: () => void;
  onSave: (h: Household) => void | Promise<void>;
  sois: string[];
  onManageMembers?: () => void;
}) {
  const [form, setForm] = useState<Household>({
    ...value,
    soi: value.soi ?? "",
    vulnerableTypes: normalizeTags(value.vulnerableTypes),
  });

  const toggleTag = (code: TagCode) => {
    setForm((f) => {
      const set = new Set(f.vulnerableTypes ?? []);
      set.has(code) ? set.delete(code) : set.add(code);
      return { ...f, vulnerableTypes: Array.from(set) as TagCode[] };
    });
  };

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="p-4 flex items-center justify-between shadow-sm">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="px-2">✕</button>
        </div>

        <div className="p-4 grid md:grid-cols-2 gap-3">
          <Field label="บ้านเลขที่">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              value={form.houseNo ?? ""}
              onChange={(e) => setForm({ ...form, houseNo: e.target.value })}
            />
          </Field>
          <Field label="ชื่อ/หัวหน้าครัวเรือน">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              value={form.name ?? ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="ซอย">
            <select
              className="w-full rounded-xl shadow-sm p-2 bg-white"
              value={form.soi ?? ""}
              onChange={(e) => setForm({ ...form, soi: e.target.value })}
            >
              <option value="">— เลือกซอย —</option>
              {sois.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="ละติจูด (Latitude)">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              placeholder="เช่น 6.54123"
              value={form.lat ?? ""}
              onChange={(e) =>
                setForm({ ...form, lat: toNumOrNull(e.target.value) })
              }
              inputMode="decimal"
            />
          </Field>
          <Field label="ลองจิจูด (Longitude)">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              placeholder="เช่น 101.28045"
              value={form.lng ?? ""}
              onChange={(e) =>
                setForm({ ...form, lng: toNumOrNull(e.target.value) })
              }
              inputMode="decimal"
            />
          </Field>

          <div className="md:col-span-2">
            <div className="text-xs text-slate-600 mb-2">กลุ่มเปราะบาง</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TAGS.map((t) => {
                const active = (form.vulnerableTypes ?? []).includes(
                  t.code as TagCode
                );
                return (
                  <label
                    key={t.code}
                    className={`rounded-xl p-3 flex items-center gap-2 cursor-pointer shadow-sm ${
                      active
                        ? "bg-pink-50 ring-1 ring-pink-300"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleTag(t.code as TagCode)}
                    />
                    <span
                      className={`${chipClass()} ${
                        PASTEL_CLASS[t.code] || ""
                      }`}
                    >
                      ⚠️ {LABEL[t.code] ?? t.code}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-wrap justify-between md:justify-end gap-2 shadow-inner">
          {onManageMembers && value.id && (
            <button
              type="button"
              onClick={onManageMembers}
              className="px-4 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100"
            >
              👥 จัดการสมาชิกในบ้าน
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl shadow">
              ยกเลิก
            </button>
            <button
              onClick={async () => {
                if (!form.houseNo || !form.name || !form.soi) {
                  alert("กรุณากรอก 'บ้านเลขที่' 'ชื่อหัวหน้าครัวเรือน' และเลือก 'ซอย'");
                  return;
                }
                await onSave(form);
              }}
              className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:bg-pink-700"
            >
              บันทึก
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   Edit Member Modal (แก้ไขข้อมูลรายบุคคล)
   ========================================================= */
function EditMemberModal({
  member,
  onClose,
}: {
  member: Member;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName:
      member.fullName ?? [member.firstName, member.lastName].filter(Boolean).join(" "),
    gender: member.gender ?? "",
    birthDate: toDateInputValue(member.birthDate),
    isHead: !!member.isHead,
    riskTags: Array.isArray(member.riskTags) ? (member.riskTags as TagCode[]) : [],
    canSelfCare: member.canSelfCare as boolean | undefined,
    // ⬇️ state ใหม่สำหรับกำหนดคลอด
    pregDueDate: toDateInputValue(member.pregnancy?.dueDate),
  });

  const hasPregnantTag = (form.riskTags ?? []).includes("pregnant" as TagCode);

  const toggleTag = (code: TagCode) => {
    setForm((v) => {
      const set = new Set(v.riskTags ?? []);
      set.has(code) ? set.delete(code) : set.add(code);
      return { ...v, riskTags: Array.from(set) as TagCode[] };
    });
  };

  const save = async () => {
    try {
      setSaving(true);
      const patch: any = {
        fullName: (form.fullName || "").trim(),
        gender: (form.gender || "").trim(),
        isHead: !!form.isHead,
        riskTags: normalizeTags(form.riskTags),
      };

      // วันเกิด
      if (form.birthDate) {
        const d = new Date(form.birthDate);
        patch.birthDate = Timestamp.fromDate(d);
      } else {
        patch.birthDate = null;
      }

      // ช่วยเหลือตัวเอง
      if (form.canSelfCare === undefined) {
        patch.canSelfCare = null;
      } else {
        patch.canSelfCare = !!form.canSelfCare;
      }

      // ⬇️ ตั้งครรภ์: บันทึก pregnancy.dueDate เมื่อมีแท็ก pregnant และมีค่ากำหนดคลอด
      if (hasPregnantTag && form.pregDueDate) {
        const dd = new Date(form.pregDueDate);
        patch.pregnancy = { dueDate: Timestamp.fromDate(dd) };
      } else {
        // ถ้าเอาแท็กออก หรือไม่มีค่า → ล้าง pregnancy
        patch.pregnancy = null;
      }

      // 1) อัปเดตสมาชิก
      await updateDoc(fsDoc(db, "members", member.id), patch);

      // 2) activities + 3) followups (เมื่อมี dueDate)
      if (hasPregnantTag && form.pregDueDate) {
        const due = new Date(form.pregDueDate);
        const dueTs = Timestamp.fromDate(due);

        try {
          await addDoc(collection(db, "activities"), {
            community: member.community || COMMUNITY,
            type: "member.pregnancy.dueDate.set",
            description: `บันทึกกำหนดคลอดให้สมาชิก: ${
              member.fullName || member.id
            }`,
            householdId: member.householdId || null,
            memberId: member.id,
            occurredAt: dueTs,
            createdBy: auth.currentUser?.uid || "unknown",
            createdAt: serverTimestamp(),
          });
        } catch {}

        try {
          await addDoc(collection(db, "followups"), {
            community: member.community || COMMUNITY,
            type: "pregnancy.followup",
            title: "ติดตามสตรีมีครรภ์ (ใกล้กำหนดคลอด)",
            status: "open",
            memberId: member.id,
            householdId: member.householdId || null,
            dueDate: dueTs,
            createdBy: auth.currentUser?.uid || "unknown",
            createdAt: serverTimestamp(),
          });
        } catch {}
      }

      onClose();
    } catch (e: any) {
      alert("บันทึกไม่สำเร็จ: " + (e?.message ?? ""));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center p-4 z-[60]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="p-4 flex items-center justify-between shadow-sm">
          <h2 className="text-lg font-semibold">แก้ไขสมาชิก</h2>
          <button onClick={onClose} className="px-2">✕</button>
        </div>

        <div className="p-4 grid md:grid-cols-2 gap-3">
          <Field label="ชื่อ-สกุล (fullName)">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
          </Field>
          <Field label="เพศ">
            <input
              className="w-full rounded-xl shadow-sm p-2"
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
            />
          </Field>
          <Field label="วันเกิด">
            <input
              type="date"
              className="w-full rounded-xl shadow-sm p-2"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
              max={new Date().toISOString().slice(0, 10)}
              min="1900-01-01"
            />
          </Field>

          <Field label="สถานะในครัวเรือน">
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={form.isHead === true}
                  onChange={() => setForm({ ...form, isHead: true })}
                />
                หัวหน้าครัวเรือน
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={form.isHead === false}
                  onChange={() => setForm({ ...form, isHead: false })}
                />
                สมาชิก
              </label>
            </div>
          </Field>

          <div className="md:col-span-2">
            <div className="text-xs text-slate-600 mb-2">
              กลุ่มเปราะบาง (รายบุคคล)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TAGS.map((t) => {
                const active = (form.riskTags ?? []).includes(t.code as TagCode);
                return (
                  <label
                    key={t.code}
                    className={`rounded-xl p-3 flex items-center gap-2 cursor-pointer shadow-sm ${
                      active
                        ? "bg-pink-50 ring-1 ring-pink-300"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleTag(t.code as TagCode)}
                    />
                    <span
                      className={`${chipClass()} ${
                        PASTEL_CLASS[t.code] || ""
                      }`}
                    >
                      ⚠️ {LABEL[t.code] ?? t.code}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* ⬇️ ช่อง “กำหนดคลอด” แสดงเฉพาะเมื่อมีแท็ก pregnant */}
          {hasPregnantTag && (
            <Field label="กำหนดคลอด">
              <input
                type="date"
                className="w-full rounded-xl shadow-sm p-2"
                value={form.pregDueDate || ""}
                onChange={(e) =>
                  setForm({ ...form, pregDueDate: e.target.value })
                }
                min={new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
                  .toISOString()
                  .slice(0, 10)}
              />
            </Field>
          )}

          <Field label="ช่วยเหลือตัวเอง">
            <select
              className="w-full rounded-xl shadow-sm p-2 bg-white"
              value={
                form.canSelfCare === undefined
                  ? ""
                  : form.canSelfCare
                  ? "1"
                  : "0"
              }
              onChange={(e) =>
                setForm({
                  ...form,
                  canSelfCare:
                    e.target.value === ""
                      ? undefined
                      : e.target.value === "1",
                })
              }
            >
              <option value="">-</option>
              <option value="1">ได้</option>
              <option value="0">ไม่ได้</option>
            </select>
          </Field>
        </div>

        <div className="p-4 flex justify-end gap-2 shadow-inner">
          <button onClick={onClose} className="px-4 py-2 rounded-xl shadow">
            ยกเลิก
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-pink-600 text-white shadow hover:bg-pink-700 disabled:opacity-60"
          >
            {saving ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- small Field wrapper ---------- */
function Field({
  label,
  children,
  span2,
}: {
  label: string;
  children: ReactNode;
  span2?: boolean;
}) {
  return (
    <label className={`${span2 ? "md:col-span-2" : ""} space-y-1`}>
      <span className="text-xs text-slate-600">{label}</span>
      {children}
    </label>
  );
}
