// src/pages/ImportMembers.tsx
import { useMemo, useState } from "react";
import * as Papa from "papaparse"; // ใช้รูปแบบ namespace ให้ทำงานกับ @types/papaparse แน่นอน
import type { ParseResult } from "papaparse";
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase";

const COMMUNITY = "ผังเมือง4";

// แถวดิบจาก CSV
type RawRow = {
  householdId?: string;
  firstName?: string;
  lastName?: string;
  gender?: string;
  birthDate?: string;      // 1990-03-12, 12/03/1990, ฯลฯ
  isHead?: string | boolean;
  community?: string;
};

// เอกสารที่จะเขียนลง Firestore
type MemberDoc = {
  householdId: string;
  firstName: string;
  lastName: string;
  gender?: string;
  birthDate?: string;      // เก็บเป็น string ได้ – โค้ดหน้ารายชื่อ/แดชบอร์ดของคุณรองรับแล้ว
  isHead: boolean;
  community: string;
  createdAt: any;
};

export default function ImportMembers() {
  const [fileName, setFileName] = useState<string>("");
  const [rows, setRows] = useState<MemberDoc[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const canImport = rows.length > 0 && !busy;

  function normalizeBoolean(v: unknown): boolean {
    const s = String(v ?? "").trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes" || s === "y" || s === "หัวหน้า";
  }

  function sanitize(r: RawRow): MemberDoc | null {
    const householdId = String(r.householdId ?? "").trim();
    const first = String(r.firstName ?? "").trim();
    const last = String(r.lastName ?? "").trim();

    if (!householdId || !first) return null;

    const out: MemberDoc = {
      householdId,
      firstName: first,
      lastName: last,
      gender: r.gender ? String(r.gender).trim() : undefined,
      birthDate: r.birthDate ? String(r.birthDate).trim() : undefined,
      isHead: normalizeBoolean(r.isHead),
      community: String(r.community ?? COMMUNITY).trim() || COMMUNITY,
      createdAt: serverTimestamp(),
    };
    return out;
  }

  function handleFile(f: File) {
    setFileName(f.name);
    setErr(null);
    setRows([]);

    Papa.parse<RawRow>(f, {
      header: true,
      skipEmptyLines: true,
      complete: (res: ParseResult<RawRow>) => {
        const cleaned: MemberDoc[] = res.data
          .map((r: RawRow) => sanitize(r))
          .filter((x: MemberDoc | null): x is MemberDoc => x !== null);

        setRows(cleaned);
      },
      error: (e) => setErr(e.message),
    });
  }

  async function importNow() {
    if (!canImport) return;
    setBusy(true);
    setErr(null);

    try {
      // เขียนแบบ batch ทีละ ~400–450 records/commit (กันเกินลิมิต)
      const CHUNK = 400;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = rows.slice(i, i + CHUNK);

        slice.forEach((m: MemberDoc) => {
          const ref = doc(collection(db, "members")); // สร้าง id อัตโนมัติ
          batch.set(ref, m);
        });

        await batch.commit();
      }

      alert(`นำเข้าแล้ว ${rows.length} รายการ`);
      setRows([]);
      setFileName("");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setErr(msg);
    } finally {
      setBusy(false);
    }
  }

  const preview = useMemo(() => rows.slice(0, 20), [rows]);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">นำเข้าข้อมูลสมาชิก (CSV)</h1>

      <div className="rounded-xl bg-white p-4 shadow space-y-3">
        <div className="flex items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          {fileName && <span className="text-slate-600">ไฟล์: {fileName}</span>}
        </div>

        <p className="text-sm text-slate-600">
          ต้องมีคอลัมน์อย่างน้อย: <code>householdId, firstName</code> &nbsp;
          (ตัวเลือก: <code>lastName, gender, birthDate, isHead, community</code>)
        </p>

        <div className="flex items-center gap-2">
          <button
            disabled={!canImport}
            onClick={importNow}
            className={`px-4 py-2 rounded-xl text-white ${
              canImport ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-400"
            }`}
          >
            {busy ? "กำลังนำเข้า…" : `นำเข้า (${rows.length})`}
          </button>
          {err && <span className="text-red-600 text-sm">{err}</span>}
        </div>
      </div>

      {/* preview */}
      {rows.length > 0 && (
        <div className="rounded-xl bg-white p-4 shadow">
          <div className="font-semibold mb-2">ตัวอย่าง 20 แถวแรก</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">householdId</th>
                  <th className="p-2 text-left">firstName</th>
                  <th className="p-2 text-left">lastName</th>
                  <th className="p-2 text-left">gender</th>
                  <th className="p-2 text-left">birthDate</th>
                  <th className="p-2 text-left">isHead</th>
                  <th className="p-2 text-left">community</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {preview.map((r: MemberDoc, i: number) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="p-2">{r.householdId}</td>
                    <td className="p-2">{r.firstName}</td>
                    <td className="p-2">{r.lastName}</td>
                    <td className="p-2">{r.gender ?? "-"}</td>
                    <td className="p-2">{r.birthDate ?? "-"}</td>
                    <td className="p-2">{r.isHead ? "true" : "false"}</td>
                    <td className="p-2">{r.community}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
