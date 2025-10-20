const { admins } = require("../config/admins");

function isAdmin(req, res, next) {
  const uid = req.user?.uid; // ต้องได้ uid จาก token
  if (admins.includes(uid)) {
    return next(); // ผ่าน → เป็น admin
  }
  return res.status(403).json({ ok: false, error: "Permission denied" });
}

module.exports = isAdmin;
