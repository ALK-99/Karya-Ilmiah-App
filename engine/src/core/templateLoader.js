const fs = require("fs");
const path = require("path");

const TEMPLATE_DIR = path.join(__dirname, "..", "templates");

function daftarTemplate() {
  return fs
    .readdirSync(TEMPLATE_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.replace(".json", ""));
}

function muatTemplate(templateId) {
  const file = path.join(TEMPLATE_DIR, `${templateId}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Template "${templateId}" tidak ditemukan. Template tersedia: ${daftarTemplate().join(", ")}`
    );
  }
  const data = JSON.parse(fs.readFileSync(file, "utf-8"));

  // validasi field wajib - supaya salah ketik di JSON ketahuan sekarang,
  // bukan nanti pas lagi export dan bikin mandek
  const wajib = ["id", "bahasa", "kertas", "font", "spasiBaris", "perataan", "sistemKutipan", "jenisDidukung"];
  for (const field of wajib) {
    if (!(field in data)) {
      throw new Error(`Template "${templateId}" tidak lengkap: field "${field}" hilang.`);
    }
  }
  return data;
}

module.exports = { muatTemplate, daftarTemplate };
