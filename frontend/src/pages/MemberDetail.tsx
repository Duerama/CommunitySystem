// src/pages/MemberDetail.tsx
import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { db } from "../firebase";
import { doc, onSnapshot, getDoc, Timestamp } from "firebase/firestore";
import type { DocumentData } from "firebase/firestore";
import { TAGS, LABEL, PASTEL_CLASS, type TagCode } from "../constants/tags";

/* ---------- utils ---------- */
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
function normalizeTags(raw: any): TagCode[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: TagCode[] = [];
  for (const t of arr) {
    if (!t) continue;
    const s = String(t).trim();
    if (s === "patient") { out.push("bedridden"); continue; }
    if (s === "lowIncome") { out.push("lowIncome"); continue; }
    if (TAGS.some((x) => x.code === s)) out.push(s as TagCode);
  }
  return Array.from(new Set(out));
}
const chip = "px-2 py-0.5 rounded-full text-xs font-medium";

/* ---------- types ---------- */
type Member = {
  id: string;
  fullName?: string;         // ✅ ใหม่
  firstName?: string;
  lastName?: string;
  gender?: string;
  birthDate?: any;
  isHead?: boolean;
  householdId?: string;
  community?: string;
  riskTags?: TagCode[];      // ✅ ใหม่ (รายบุคคล)
  canSelfCare?: boolean;     // ✅ ใหม่ (true=ได้ / false=ไม่ได้)
};
type Household = {
  id: string;
  houseNo?: string;
  name?: string;             // หัวหน้าครัวเรือน (รองรับ headName ที่ map เป็น name ไว้แล้ว)
  soi?: string;
  address?: string;
  vulnerableTypes?: TagCode[]; // ระดับบ้าน
  community?: string;
};

export default function MemberDetail() {
  const { id = "" } = useParams();
  const nav = useNavigate();

  const [m, setM] = useState<Member | null>(null);
  const [hh, setHH] = useState<Household | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // realtime member
  useEffect(() => {
    if (!id) return;
    const unsub = onSnapshot(
      doc(db, "members", id),
      async (snap) => {
        if (!snap.exists()) {
          setErr("ไม่พบข้อมูลสมาชิก");
          setM(null);
          return;
        }
        const v = snap.data() as DocumentData;

        // ✅ รองรับ fullName + fallback first/last
        const member: Member = {
          id: snap.id,
          fullName: (v.fullName ?? `${v.firstName ?? ""} ${v.lastName ?? ""}`).trim(),
          firstName: v.firstName ?? "",
          lastName: v.lastName ?? "",
          gender: v.gender ?? "",
          birthDate: v.birthDate,
          isHead: !!v.isHead,
          householdId: v.householdId ?? "",
          community: v.community ?? "",
          riskTags: Array.isArray(v.riskTags)
            ? v.riskTags.map((x: any) => String(x) as TagCode)
            : [],
          canSelfCare: v.canSelfCare === true ? true : (v.canSelfCare === false ? false : undefined),
        };
        setM(member);

        // household (one-shot)
        if (member.householdId) {
          const hhSnap = await getDoc(doc(db, "households", member.householdId));
          if (hhSnap.exists()) {
            const h = hhSnap.data() as DocumentData;
            setHH({
              id: hhSnap.id,
              houseNo: h.houseNo ?? "",
              name: (h.headName ?? h.name ?? "") as string,
              soi: h.soi ?? "",
              address: h.address ?? "",
              vulnerableTypes: normalizeTags(h.vulnerableTypes),
              community: h.community ?? "",
            });
          } else {
            setHH(null);
          }
        } else {
          setHH(null);
        }
        setErr(null);
      },
      (e) => setErr(e.message || "โหลดข้อมูลไม่สำเร็จ")
    );
    return () => unsub();
  }, [id]);

  // แสดงชื่อ: fullName > first+last
  const displayName =
    m?.fullName?.trim() ||
    [m?.firstName, m?.lastName].filter(Boolean).join(" ");

  const age = useMemo(() => calcAge(m?.birthDate), [m?.birthDate]);

  // กลุ่มเปราะบางของ “บุคคล” ถ้าไม่มี → fallback เป็นของ “บ้าน”
  const tags =
    (m?.riskTags && m.riskTags.length > 0)
      ? m.riskTags
      : (hh?.vulnerableTypes ?? []);

  return (
    <div className="p-6 space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-bold">ข้อมูลสมาชิก (รายบุคคล)</h1>
        <button onClick={() => nav(-1)} className="px-3 py-2 rounded bg-slate-100 shadow">
          ⬅️ กลับ
        </button>
      </div>

      {err && <div className="text-red-600">{err}</div>}

      <div className="grid md:grid-cols-3 gap-4">
        {/* หลัก */}
        <div className="md:col-span-2">
          <div className="bg-white rounded-2xl shadow p-4">
            <div className="text-lg font-semibold mb-2">{displayName || "-"}</div>

            <div className="text-slate-700 space-y-1">
              <div>
                เพศ: <b>{m?.gender || "-"}</b>
                {" "}·{" "}
                อายุ: <b>{age != null ? `${age} ปี` : "-"}</b>
                {" "}·{" "}
                สถานะครัวเรือน: <b>{m?.isHead ? "หัวหน้าครัวเรือน" : "สมาชิก"}</b>
              </div>
              <div>
                ชุมชน: <b>{m?.community || hh?.community || "-"}</b>
              </div>
            </div>

            {/* กลุ่มเปราะบาง (รายบุคคล) */}
            <div className="mt-4">
              <div className="text-sm text-slate-600 mb-1">กลุ่มเปราะบางของบุคคล</div>
              {(!tags || tags.length === 0) ? (
                <div className="text-slate-400">—</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {tags.map((code) => (
                    <span key={code} className={`${chip} ${PASTEL_CLASS[code] || ""}`}>
                      ⚠️ {LABEL[code] ?? code}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* ความสามารถในการช่วยเหลือตัวเอง */}
            <div className="mt-4">
              <div className="text-sm text-slate-600 mb-1">การช่วยเหลือตัวเอง</div>
              {m?.canSelfCare === true && (
                <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                  ✅ ช่วยเหลือตัวเองได้
                </span>
              )}
              {m?.canSelfCare === false && (
                <span className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                  ❗ ต้องได้รับการช่วยเหลือ
                </span>
              )}
              {m?.canSelfCare === undefined && <span className="text-slate-400">—</span>}
            </div>
          </div>
        </div>

        {/* ข้อมูลครัวเรือน */}
        <div>
          <div className="bg-white rounded-2xl shadow p-4">
            <div className="font-semibold text-slate-700 mb-2">ข้อมูลครัวเรือน</div>
            <div className="space-y-1 text-slate-700">
              <div>บ้านเลขที่: <b>{hh?.houseNo || "-"}</b></div>
              <div>หัวหน้าครัวเรือน: <b>{hh?.name || "-"}</b></div>
              <div>ซอย: <b>{hh?.soi || "-"}</b></div>
              <div>ที่อยู่ (เก่า): <b>{hh?.address || "-"}</b></div>
              <div>ชุมชน: <b>{hh?.community || "-"}</b></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
