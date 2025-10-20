const { z } = require('zod');
const isoDate = z.string().refine(v => !isNaN(Date.parse(v)), 'invalid date');

const base = {
  event_type: z.enum(['disaster','disease','other'], { required_error: 'event_type is required' }),
  title:      z.string().min(1, 'title is required'),
  description:z.string().optional(),
  event_date: isoDate,
  severity:   z.number().int().min(1).max(5).optional(),
  loc_lat:    z.number().min(-90).max(90).optional(),
  loc_lng:    z.number().min(-180).max(180).optional(),
  affected_households: z.array(z.string()).optional().default([]),
};

const createEventSchema = z.object(base);
const updateEventSchema = z.object({
  event_type: base.event_type.optional(),
  title:      base.title.optional(),
  description:base.description,
  event_date: base.event_date.optional(),
  severity:   base.severity,
  loc_lat:    base.loc_lat,
  loc_lng:    base.loc_lng,
  affected_households: base.affected_households,
}).strict().refine(obj => Object.keys(obj).length > 0, 'no fields to update');

module.exports = { createEventSchema, updateEventSchema };
