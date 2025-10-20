const { z } = require('zod');

const base = {
  name:  z.string().min(1, 'name is required'),
  type:  z.enum(['government','ngo','hospital','volunteer','other']).optional(),
  phone: z.string().optional(),
  email: z.string().email('invalid email').optional(),
  contact_person: z.string().optional(),
};

const createAgencySchema = z.object(base);
const updateAgencySchema = z.object({
  name:  base.name.optional(),
  type:  base.type,
  phone: base.phone,
  email: base.email,
  contact_person: base.contact_person,
}).strict().refine(obj => Object.keys(obj).length > 0, 'no fields to update');

module.exports = { createAgencySchema, updateAgencySchema };
