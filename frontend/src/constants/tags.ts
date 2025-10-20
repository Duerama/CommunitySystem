// src/constants/tags.ts

export const TAGS = [
  { code: "elderly",   label: "ผู้สูงอายุ" },
  { code: "disabled",  label: "ผู้พิการ" },
  { code: "pregnant",  label: "สตรีมีครรภ์" },
  { code: "child",     label: "เด็กเล็ก" },
  { code: "chronic",   label: "โรคเรื้อรัง" },
  { code: "bedridden", label: "ผู้ป่วยติดเตียง" },
  { code: "lowIncome", label: "รายได้น้อย" },   // ✅ ใช้ lowIncome ไม่มี _
] as const;

export type TagCode = typeof TAGS[number]["code"];

// label lookup
export const LABEL: Record<TagCode, string> = TAGS.reduce((acc, t) => {
  acc[t.code] = t.label;
  return acc;
}, {} as Record<TagCode, string>);

// สี pastel (bg-*)
export const PASTEL_CLASS: Record<TagCode, string> = {
  elderly:   "bg-amber-100",
  disabled:  "bg-violet-100",
  pregnant:  "bg-pink-100",
  child:     "bg-blue-100",
  chronic:   "bg-green-100",
  bedridden: "bg-rose-100",
  lowIncome: "bg-yellow-100",
};

// สี hex (ถ้าต้องใช้ inline style)
export const COLOR: Record<TagCode, string> = {
  elderly:   "#fde68a",
  disabled:  "#e9d5ff",
  pregnant:  "#fecaca",
  child:     "#bae6fd",
  chronic:   "#d9f99d",
  bedridden: "#fbcfe8",
  lowIncome: "#fcd34d",
};
