// تخزين بسيط قائم على ملفات JSON — يعمل فوراً بدون أي إعداد قاعدة بيانات،
// مناسب للتجربة والإطلاق الأولي فقط.
//
// تحذير مهم: نظام ملفات Render في الخطة المجانية "غير دائم" (ephemeral) —
// أي بيانات تُكتب هنا قد تُمسح عند إعادة نشر الخدمة أو إعادة تشغيلها.
// قبل الاعتماد على هذا في الإنتاج الفعلي، استبدل هذا الملف بقاعدة بيانات
// حقيقية (مثال: Render Postgres المجانية، أو MongoDB Atlas)، مع الحفاظ على
// نفس الدوال (list/get/insert/update) حتى لا تحتاج لتعديل أي route آخر.

const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "..", "data");

function filePathFor(collection) {
  return path.join(DATA_DIR, `${collection}.json`);
}

function ensureFile(collection) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const p = filePathFor(collection);
  if (!fs.existsSync(p)) fs.writeFileSync(p, "[]", "utf8");
  return p;
}

function readAll(collection) {
  const p = ensureFile(collection);
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return [];
  }
}

function writeAll(collection, records) {
  const p = ensureFile(collection);
  fs.writeFileSync(p, JSON.stringify(records, null, 2), "utf8");
}

const store = {
  list(collection) {
    return readAll(collection);
  },
  get(collection, id) {
    return readAll(collection).find((r) => r.id === id) || null;
  },
  insert(collection, record) {
    const all = readAll(collection);
    all.push(record);
    writeAll(collection, all);
    return record;
  },
  update(collection, id, patch) {
    const all = readAll(collection);
    const idx = all.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    all[idx] = { ...all[idx], ...patch };
    writeAll(collection, all);
    return all[idx];
  },
  remove(collection, id) {
    const all = readAll(collection);
    const next = all.filter((r) => r.id !== id);
    writeAll(collection, next);
    return next.length !== all.length;
  },
};

module.exports = { store };
