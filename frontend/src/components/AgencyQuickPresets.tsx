// src/components/AgencyQuickPresets.tsx
import { useMemo } from "react";
import { RELIEF_PRESET_AGENCIES } from "../constants/agencyPresets";

type AgencyFormValue = {
  name: string;
  contactName: string;
  phone: string;
  email: string;
  note: string;
};

type Preset = {
  id: string;
  label: string;        // ชื่อที่แสดงใน dropdown
  name: string;         // ค่า "ชื่อหน่วยงาน"
  contactName?: string;
  phone?: string;
  email?: string;
  note?: string;
};

// พรีเซ็ตเริ่มต้น (กรณีไม่เลือก onlyRelief และไม่ได้ส่ง presets เอง)
const PRESETS: Preset[] = [
  {
    id: "lao-obt",
    label: "อบต. (องค์การบริหารส่วนตำบล)",
    name: "องค์การบริหารส่วนตำบลผังเมือง4",
    note: "หน่วยงานท้องถิ่น สนับสนุนสิ่งของและงบประมาณเบื้องต้น",
  },
  {
    id: "hp-phr",
    label: "รพ.สต. (โรงพยาบาลส่งเสริมสุขภาพตำบล)",
    name: "โรงพยาบาลส่งเสริมสุขภาพตำบลผังเมือง",
    note: "ดูแลการแพทย์เบื้องต้นและข้อมูลสุขภาพชุมชน",
  },
  {
    id: "red-cross",
    label: "สภากาชาดไทย (สาขาย่อย)",
    name: "สภากาชาดไทย สาขาย่อยผังเมือง",
    note: "สนับสนุนถุงยังชีพและประสานภัยพิบัติ",
  },
];

type Props = {
  value: AgencyFormValue;
  onChange: (v: AgencyFormValue) => void;
  /** ถ้า true จะใช้ชุดพรีเซ็ต “หน่วยงานช่วยเหลือ” */
  onlyRelief?: boolean;
  /** ถ้าส่งพรีเซ็ตเองจากภายนอก จะใช้ชุดนี้แทน */
  presets?: Preset[];
};

export default function AgencyQuickPresets({
  value,
  onChange,
  onlyRelief = false,
  presets,
}: Props) {
  // ✅ ใช้ onlyRelief จริง เพื่อเลือกแหล่งพรีเซ็ตให้ TypeScript ไม่เตือน
  const LIST: Preset[] = useMemo(() => {
    if (presets?.length) return presets;
    if (onlyRelief) {
      return RELIEF_PRESET_AGENCIES.map((p) => ({
        id: p.id,
        label: p.label,
        name: p.name,
        contactName: p.contactName,
        phone: p.phone,
        email: p.email,
        note: p.note,
      }));
    }
    return PRESETS;
  }, [presets, onlyRelief]);

  function applyPreset(p: Preset) {
    const hasExisting =
      value.name || value.contactName || value.phone || value.email || value.note;

    if (hasExisting) {
      const ok = confirm("มีข้อมูลอยู่ในฟอร์มแล้ว ต้องการแทนที่ด้วยพรีเซ็ตนี้ไหม?");
      if (!ok) return;
    }

    onChange({
      name: p.name ?? value.name,
      contactName: p.contactName ?? "",
      phone: (p.phone ?? "").replace(/[^\d]/g, ""), // เก็บเฉพาะตัวเลข
      email: p.email ?? "",
      note: p.note ?? "",
    });
  }

  return (
    <div className="flex items-center gap-2">
      <label className="text-sm text-gray-500">หน่วยงานที่ใช้บ่อย:</label>
      <select
        className="rounded-xl border px-3 py-2 bg-white"
        defaultValue=""
        onChange={(e) => {
          const preset = LIST.find((x) => x.id === e.target.value);
          if (preset) applyPreset(preset);
        }}
      >
        <option value="" disabled>— เลือกพรีเซ็ต —</option>
        {LIST.map((p) => (
          <option key={p.id} value={p.id}>{p.label}</option>
        ))}
      </select>
    </div>
  );
}
