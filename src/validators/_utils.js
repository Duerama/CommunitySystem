// ตัวช่วย middleware สำหรับ validate req.body ด้วย Zod
const { ZodError } = require('zod');

function validate(schema) {
  return (req, res, next) => {
    try {
      req.validated = schema.parse(req.body); // เก็บผลไว้ที่ req.validated
      return next();
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({
          ok: false,
          error: 'validation_error',
          details: err.errors,
        });
      }
      return next(err);
    }
  };
}

module.exports = { validate };
