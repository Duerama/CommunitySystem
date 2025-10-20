const { z } = require('zod');

const isoDate = z.string().refine(v => !isNaN(Date.parse(v)), 'invalid date');

const base = {
  household_id: z.string().min(1, 'household_id is required'),
  first_name:   z.string().min(1, 'first_name is required'),
  last_name:    z.string().optional().default(''),
  gender:       z.enum(['male','female','other']).optional(),
  birth_date:   isoDate.optional(),
  phone:        z.string().optional(),
  is_head:      z.boolean().optional().default(false),
  vulnerabilities: z.array(z.string()).optional().default([]),
};

const createMemberSchema = z.object(base);

const updateMemberSchema = z.object({
  household_id: base.household_id.optional(),
  first_name:   base.first_name.optional(),
  last_name:    base.last_name,
  gender:       base.gender,
  birth_date:   base.birth_date,
  phone:        base.phone,
  is_head:      base.is_head,
  vulnerabilities: base.vulnerabilities,
}).strict().refine(obj => Object.keys(obj).length > 0, 'no fields to update');

module.exports = { createMemberSchema, updateMemberSchema };
