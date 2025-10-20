// src/validators/households.js
const { z } = require('zod');

// lat/lng ตรวจช่วงให้ถูกต้อง
const latSchema = z.number().refine(n => Math.abs(n) <= 90, 'lat must be between -90 and 90');
const lngSchema = z.number().refine(n => Math.abs(n) <= 180, 'lng must be between -180 and 180');

const createHouseholdSchema = z.object({
  name: z.string().min(1, 'name is required'),
  address: z.string().optional(),   // ที่อยู่ (ถ้ามี)
  lat: latSchema,
  lng: lngSchema,
  village: z.string().optional(),    // หมู่บ้าน (ถ้ามี)
  alley: z.string().optional(),      // ซอย (ถ้ามี)
  riskStatus: z.string().optional()  // low/medium/high หรืออะไรก็ได้
});

const updateHouseholdSchema = createHouseholdSchema.partial(); // อัปเดตบางส่วนได้

module.exports = { createHouseholdSchema, updateHouseholdSchema };
