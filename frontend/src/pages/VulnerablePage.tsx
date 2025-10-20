// src/pages/VulnerablePage.tsx
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../services/api";

// ✅ ใช้แท็กกลางให้ตรงทั้งระบบ
import { TAGS, type TagCode } from "../constants/tags";

type Household = {
  id?: string;
  houseNo?: string;
  name?: string;
  vulnerableTypes?: string[];
};

// ✅ ไทย/อังกฤษ/legacy -> code กลางของระบบ
function normalizeTag(t?: string): TagCode | null {
  if (!t) return null;
  const s = String(t).trim().toLowerCase();

  switch (s) {
    case "elderly":
    case "ผู้สูงอายุ":
      return "elderly";

    case "disabled":
    case "ผู้พิการ":
      return "disabled";

    case "pregnant":
    case "หญิงตั้งครรภ์":
    case "หญิงมีครรภ์":
    case "สตรีมีครรภ์":
      return "pregnant";

    case "child":
    case "เด็กเล็ก":
      return "child";

    case "chronic":
    case "โรคเรื้อรัง":
      return "chronic";

    // legacy: patient -> bedridden
    case "patient":
    case "ผู้ป่วย":
    case "ผู้ป่วยติดเตียง":
      return "bedridden";

    // ความหมายเดียวกันของรายได้น้อย
    case "lowincome":
    case "low_income":
    case "รายได้น้อย":
      return "lowIncome";

    default:
      return null;
  }
}

export default function VulnerablePage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [h, setH] = useState<Household | null>(null);
  const [selected, setSelected] = useState<TagCode[]>([]);

  useEffect(() => {
    let alive = true;

    async function load() {
      if (!id) return;
      setLoading(true);
      setErr(null);
      try {
        // ดึงทั้งหมดและหา record ตาม id (ตาม api ปัจจุบัน)
        const res = await api.listHouseholds();
        const raw = Array.isArray((res as any)?.data)
          ? (res as any).data
          : (res as any);

        const one: Household | undefined = (raw as Household[]).find(
          (x) => x.id === id
        );
        if (!alive) return;

        if (!one) {
          setErr("ไม่พบครัวเรือนนี้");
        } else {
          setH(one);

          // แปลงค่าที่เก็บเดิมให้เป็น code กลาง + ลบซ้ำ
          const codes = Array.from(
            new Set(
              (one.vulnerableTypes ?? [])
                .map(normalizeTag)
                .filter(Boolean) as TagCode[]
            )
          );
          setSelected(codes);
        }
      } catch (e: any) {
        if (!alive) return;
        setErr(e?.message ?? "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [id]);

  function toggle(code: TagCode) {
    setSelected((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function save() {
    if (!id) return;
    try {
      // ✅ เซฟเป็น code กลางเสมอ
      await api.updateHousehold(id, { vulnerableTypes: selected });
      alert("บันทึกสำเร็จ");
      nav("/households");
    } catch (e: any) {
      alert("บันทึกไม่สำเร็จ: " + (e?.message || ""));
    }
  }

  if (loading) return <div className="p-6">กำลังโหลด…</div>;
  if (err)
    return (
      <div className="p-6 text-rose-600">
        ผิดพลาด: {err} —{" "}
        <Link to="/households" className="underline">
          ย้อนกลับ
        </Link>
      </div>
    );
  if (!h) return null;

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-2">กำหนดกลุ่มเปราะบาง</h1>
      <div className="text-slate-600 mb-4">
        บ้านเลขที่ <span className="font-semibold">{h.houseNo}</span> —{" "}
        {h.name || "-"}
      </div>

      <div className="rounded-2xl border p-5">
        <div className="grid md:grid-cols-2 gap-4">
          {TAGS.map((t) => {
            const code = t.code as TagCode;
            const active = selected.includes(code);
            return (
              <button
                key={t.code}
                onClick={() => toggle(code)}
                className={`flex items-center gap-2 rounded-xl border p-4 text-left ${
                  active ? "bg-pink-50 border-pink-300" : "hover:bg-slate-50"
                }`}
              >
                <input type="checkbox" readOnly checked={active} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 mt-6">
          <Link to="/households" className="px-4 py-2 rounded-xl border">
            ย้อนกลับ
          </Link>
          <button
            onClick={save}
            className="px-4 py-2 rounded-xl bg-pink-600 text-white"
          >
            บันทึก
          </button>
        </div>
      </div>
    </div>
  );
}
