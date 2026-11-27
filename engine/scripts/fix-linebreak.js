/**
 * Jalan otomatis lewat "postinstall" setelah `npm install`.
 *
 * KENAPA ADA: pdfkit versi 0.21.0 punya bug asli - kodenya mengharapkan
 * require('linebreak').LineBreaker (property bernama), tapi package
 * "linebreak" resmi di npm (versi berapa pun yang dicek: 0.1.0 s/d 2.0.0)
 * cuma expose module.exports = LineBreaker langsung, tanpa property
 * bernama itu. Tanpa perbaikan ini, pdfkit crash dengan pesan
 * "linebreak.LineBreaker is not a constructor" setiap kali dipakai
 * (termasuk waktu generate PDF).
 *
 * Sempat dicoba pakai npm "overrides" + file:/alias trick, tapi npm
 * ternyata menghitung ulang path file: itu relatif ke lokasi paket yang
 * memintanya (pdfkit), bukan relatif ke root project - jadi gampang
 * salah folder tergantung di komputer/CI mana instalasi dijalankan.
 * Daripada bergantung ke perilaku npm yang rapuh itu, skrip Node biasa
 * ini langsung menimpa folder node_modules/linebreak dengan versi yang
 * benar, pakai fs biasa yang perilakunya sama persis di Linux/Windows/Mac.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const target = path.join(root, "node_modules", "linebreak");
const sumberAsli = path.join(root, "node_modules", "linebreak-real");

if (!fs.existsSync(sumberAsli)) {
  console.error(
    'fix-linebreak: node_modules/linebreak-real tidak ditemukan. Pastikan dependency "linebreak-real": "npm:linebreak@1.1.0" ada di package.json.'
  );
  process.exit(1);
}

// Hapus apa pun yang ada di situ sekarang (folder asli, symlink rusak, dll)
fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

fs.writeFileSync(
  path.join(target, "package.json"),
  JSON.stringify({ name: "linebreak", version: "1.1.0", main: "index.js" }, null, 2)
);

fs.writeFileSync(
  path.join(target, "index.js"),
  `// Dibuat otomatis oleh scripts/fix-linebreak.js - lihat komentar di file itu.
const LineBreaker = require("linebreak-real");
module.exports = LineBreaker;
module.exports.LineBreaker = LineBreaker;
module.exports.default = LineBreaker;
`
);

console.log("fix-linebreak: node_modules/linebreak berhasil diperbaiki (property .LineBreaker ditambahkan).");
