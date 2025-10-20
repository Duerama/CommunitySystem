// src/pages/MembersList.tsx
import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc as fsDoc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  Timestamp,
} from "firebase/firestore";
import type { DocumentData } from "firebase/firestore";
import { db } from "../firebase";
import { LABEL, PASTEL_CLASS, TAGS, type TagCode } from "../constants/tags";
// ✅ ใช้สิทธิ์จาก claims
import useClaims from "../hooks/useClaims";


// ค่า default เผื่อ claims ยังมาไม่ทันตอน mount
const DEFAULT_COMMUNITY = "ผังเมือง4";

/* ---------------- Types ---------------- */
type Household = {
  id: string;
  houseNo?: string;
  soi?: string;
  name?: string; // ชื่อหัวหน้าครัวเรือนจากเอกสารครัวเรือน
  vulnerableTypes?: TagCode[];
};

type Member = {
  id: string;
  firstName?: string;
  lastName?: string;
  gender?: string;
  birthDate?: any; // Date | string | Timestamp
  isHead?: boolean;
  householdId: string;
  community?: string;
  vulnerableTypes?: TagCode[]; // ถ้ามีที่ตัวบุคคล
  canSelfCare?: boolean;       // ✅ ช่องติ๊ก "ช่วยเหลือตัวเองได้ไหม"
};

/* ---------------- Utils ---------------- */
function toDateSafe(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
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
    const s = String(t || "").trim();
    if (!s) continue;
    if (s === "patient") out.push("bedridden");
    else if (s === "lowIncome") out.push("lowIncome");
    else if (TAGS.some((x) => x.code === s)) out.push(s as TagCode);
  }
  return Array.from(new Set(out));
}
const chip = "px-2 py-0.5 rounded-full text-xs font-medium";

/* ========================================================= */
export default function MembersList() {
  // ✅ โหลดสิทธิ์จาก token
  const claims = useClaims();
  const role = claims?.role;
  const myCommunity = claims?.community || DEFAULT_COMMUNITY;
  const myHouseholdId = claims?.householdId || "";

  const [householdsMap, setHouseholdsMap] = useState<Record<string, Household>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [sois, setSois] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [soiFilter, setSoiFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);

  /* --- โหลดรายชื่อซอยจาก configs/{community} --- */
  useEffect(() => {
    const cfgRef = fsDoc(db, "configs", myCommunity);
    const unsub = onSnapshot(
      cfgRef,
      (snap) => {
        const data = snap.data() as any;
        const arr = Array.isArray(data?.sois)
          ? data.sois.map((s: any) => String(s)).filter(Boolean)
          : [];
        setSois(arr);
      },
      () => setSois([])
    );
    return () => unsub();
  }, [myCommunity]);

  /* --- โหลด households (ไว้หาซอย/บ้านเลขที่/ชื่อหัวหน้า/แท็กบ้าน) --- */
  useEffect(() => {
    const q1 = query(
      collection(db, "households"),
      where("community", "==", myCommunity)
    );
    const unsub = onSnapshot(
      q1,
      (snap) => {
        const map: Record<string, Household> = {};
        snap.docs.forEach((d) => {
          const v = d.data() as DocumentData;
          map[d.id] = {
            id: d.id,
            houseNo: v.houseNo ?? "",
            soi: v.soi ?? "",
            name: v.name ?? "",
            vulnerableTypes: normalizeTags(v.vulnerableTypes),
          };
        });
        setHouseholdsMap(map);
      },
      () => setHouseholdsMap({})
    );
    return () => unsub();
  }, [myCommunity]);

  /* --- โหลดสมาชิก: realtime ตาม community; ถ้า schema เก่า → fallback --- */
  useEffect(() => {
    setLoading(true);
    const primary = query(
      collection(db, "members"),
      where("community", "==", myCommunity)
    );
    const unsub = onSnapshot(
      primary,
      async (snap) => {
        if (snap.size > 0) {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
            vulnerableTypes: normalizeTags((d.data() as any)?.vulnerableTypes),
          })) as Member[];
          setMembers(list);
          setLoading(false);
          return;
        }
        // fallback: householdId in community (แบ่งชุดละ 10)
        const hhIds = Object.keys(householdsMap);
        if (hhIds.length === 0) {
          setMembers([]);
          setLoading(false);
          return;
        }
        const chunks: string[][] = [];
        for (let i = 0; i < hhIds.length; i += 10) chunks.push(hhIds.slice(i, i + 10));
        const all: Member[] = [];
        for (const c of chunks) {
          const q2 = query(collection(db, "members"), where("householdId", "in", c));
          const s2 = await getDocs(q2);
          s2.docs.forEach((d) =>
            all.push({
              id: d.id,
              ...(d.data() as any),
              vulnerableTypes: normalizeTags((d.data() as any)?.vulnerableTypes),
            } as Member)
          );
        }
        setMembers(all);
        setLoading(false);
      },
      () => {
        setMembers([]);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [householdsMap, myCommunity]);

  /* --- รวมแท็กของ “คน” กับ “บ้าน” --- */
  function memberTags(m: Member): TagCode[] {
    const hh = householdsMap[m.householdId];
    const a = normalizeTags(m.vulnerableTypes);
    const b = normalizeTags(hh?.vulnerableTypes);
    return Array.from(new Set([...(a || []), ...(b || [])]));
  }

  /* --- ฟิลเตอร์ตามสิทธิ์ + คำค้น + ซอย --- */
  const filteredMembers = useMemo(() => {
    const text = q.trim().toLowerCase();
    return members.filter((m) => {
      // ✅ household เห็นเฉพาะบ้านตัวเอง
      if (role === "household" && m.householdId !== myHouseholdId) return false;

      const hh = householdsMap[m.householdId];
      const soi = (hh?.soi || "").toLowerCase();
      const houseNo = (hh?.houseNo || "").toLowerCase();
      const name = `${m.firstName || ""} ${m.lastName || ""}`.toLowerCase();

      if (soiFilter && soi !== soiFilter.toLowerCase()) return false;
      if (!text) return true;
      return name.includes(text) || houseNo.includes(text) || soi.includes(text);
    });
  }, [members, householdsMap, q, soiFilter, role, myHouseholdId]);

  /* --- จัดกลุ่มตามบ้าน + จัดเรียง: ซอย > บ้านเลขที่ > หัวหน้าครัวเรือนขึ้นก่อน --- */
  const groups = useMemo(() => {
    const byId = new Map<string, { hh: Household; members: Member[] }>();
    for (const m of filteredMembers) {
      const hh = householdsMap[m.householdId];
      if (!hh) continue;
      if (!byId.has(hh.id)) byId.set(hh.id, { hh, members: [] });
      byId.get(hh.id)!.members.push(m);
    }
    const arr = Array.from(byId.values());
    arr.sort((A, B) => {
      const s = (A.hh.soi || "").localeCompare(B.hh.soi || "");
      if (s !== 0) return s;
      return (A.hh.houseNo || "").localeCompare(B.hh.houseNo || "");
    });
    arr.forEach((g) =>
      g.members.sort(
        (a, b) => Number(b.isHead) - Number(a.isHead) || (a.lastName || "").localeCompare(b.lastName || "")
      )
    );
    return arr;
  }, [filteredMembers, householdsMap]);

  /* --- อัปเดตช่องติ๊กช่วยเหลือตัวเอง --- */
  async function toggleSelfCare(m: Member, checked: boolean) {
    // ✅ อนุญาต: แอดมิน หรือ เจ้าบ้านของบ้านนั้น ๆ เท่านั้น
    const isOwner = role === "admin" || (role === "household" && m.householdId === myHouseholdId);
    if (!isOwner) {
      alert("คุณไม่มีสิทธิ์แก้ไขสมาชิกบ้านนี้");
      return;
    }
    try {
      await updateDoc(fsDoc(db, "members", m.id), { canSelfCare: checked });
    } catch (e) {
      alert("อัปเดตไม่สำเร็จ");
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h1 className="text-xl font-bold">
          สมาชิกทั้งหมด — {myCommunity}
          {role === "household" && myHouseholdId ? " (บ้านของฉัน)" : ""}
        </h1>

        <div className="flex flex-wrap gap-2">
          <select
            value={soiFilter}
            onChange={(e) => setSoiFilter(e.target.value)}
            className="px-3 py-2 rounded-lg shadow-sm bg-white"
            disabled={role === "household"} // ✅ เจ้าบ้านไม่ต้องกรองซอย (เห็นแค่บ้านตัวเอง)
          >
            <option value="">ซอยทั้งหมด</option>
            {sois.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหา ชื่อ / บ้านเลขที่ / ซอย"
            className="px-3 py-2 rounded-lg shadow-sm"
          />
        </div>
      </div>

      {loading && <div>กำลังโหลด…</div>}

      {groups.length === 0 ? (
        <div className="text-slate-500">ไม่พบสมาชิกที่ตรงเงื่อนไข</div>
      ) : (
        groups.map(({ hh, members }) => {
          const headNameFromHH = hh.name || "";
          const headRow = members.find((m) => m.isHead);
          const headName =
            headRow
              ? `${headRow.firstName || ""} ${headRow.lastName || ""}`.trim() || headNameFromHH
              : headNameFromHH;

          return (
            <div key={hh.id} className="bg-white rounded-2xl shadow-md overflow-hidden">
              {/* หัวกลุ่ม: บ้านเลขที่ + ชื่อหัวหน้าครัวเรือน + ซอย */}
              <div className="px-4 py-3 bg-slate-50 flex flex-wrap items-center justify-between">
                <div className="font-semibold">
                  บ้านเลขที่ {hh.houseNo || "-"} — หัวหน้าครัวเรือน: {headName || "-"}
                  {hh.soi ? ` — ซอย ${hh.soi}` : ""}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="p-2 text-left">ชื่อ-สกุล</th>
                      <th className="p-2 text-left">อายุ</th>
                      <th className="p-2 text-left">สถานะ</th>
                      <th className="p-2 text-left">กลุ่มเปราะบาง</th>
                      <th className="p-2 text-left">ช่วยเหลือตัวเองได้ไหม</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {members.map((m) => {
                      const age = calcAge(m.birthDate);
                      const tags = memberTags(m);
                      const canEdit =
                        role === "admin" || (role === "household" && m.householdId === myHouseholdId);

                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="p-2">{`${m.firstName || "-"} ${m.lastName || ""}`}</td>
                          <td className="p-2">{age != null ? `${age} ปี` : "-"}</td>
                          <td className="p-2">{m.isHead ? "หัวหน้าครัวเรือน" : "-"}</td>
                          <td className="p-2">
                            {tags.length === 0 ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {tags.map((t) => (
                                  <span key={t} className={`${chip} ${PASTEL_CLASS[t] || ""}`}>
                                    ⚠️ {LABEL[t] ?? t}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-2">
                            <label className="inline-flex items-center gap-2 select-none">
                              <input
                                type="checkbox"
                                checked={!!m.canSelfCare}
                                onChange={(e) => toggleSelfCare(m, e.target.checked)}
                                disabled={!canEdit} // ✅ เจ้าของบ้านตัวเอง/แอดมินเท่านั้น
                              />
                              <span className="text-xs">
                                {m.canSelfCare ? "ได้" : "ไม่ได้"}
                              </span>
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
