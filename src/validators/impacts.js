const { z } = require('zod');

const base = {
  household_id: z.string().min(1, 'household_id is required'),
  event_id:     z.string().min(1, 'event_id is required'),
  damage_level: z.enum(['none','low','medium','high','destroyed']).optional(),
  assistance_needed: z.string().optional(),
  notes: z.string().optional(),
};

const createImpactSchema = z.object(base);
const updateImpactSchema = z.object({
  household_id: base.household_id.optional(),
  event_id:     base.event_id.optional(),
  damage_level: base.damage_level,
  assistance_needed: base.assistance_needed,
  notes: base.notes,
}).strict().refine(obj => Object.keys(obj).length > 0, 'no fields to update');

module.exports = { createImpactSchema, updateImpactSchema };
