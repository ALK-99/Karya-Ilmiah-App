// Tahap 4a: Integrasi Ollama (mesin AI lokal, gratis, jalan di komputer
// user sendiri - BUKAN API berbayar). Modul ini CUMA ngobrol ke server
// Ollama di localhost:11434 (alamat bawaan Ollama kalau sudah terpasang
// dan jalan). Kalau Ollama belum terpasang/belum jalan, semua fungsi di
// sini gagal dengan sopan (terhubung: false) - TIDAK BOLEH bikin aplikasi
// crash, karena fitur AI ini opsional, bukan syarat aplikasi bisa dipakai.
//
// Kenapa pakai fetch bawaan Node (bukan paket tambahan seperti axios)?
// Electron 31 pakai Node 20+ yang sudah punya fetch global - jadi nggak
// perlu nambah dependency baru cuma buat ini.

const http = require("http");

const HOST_OLLAMA = "127.0.0.1";
const PORT_OLLAMA = 11434;

// PENTING: pakai modul "http" bawaan Node, BUKAN fetch(). Di proses utama
// Electron (versi modern), fetch() jalan lewat mesin jaringan Chromium,
// yang di komputer dengan proxy sistem aktif (lumrah di laptop
// kantor/kampus, dan juga di lingkungan development ini) bisa ikut
// mengarahkan panggilan ke 127.0.0.1 lewat proxy itu - padahal Ollama
// jalan lokal dan sama sekali tidak butuh proxy. Modul "http" Node
// langsung buka koneksi TCP sendiri, tidak lewat pengaturan proxy apa
// pun, jadi selalu akurat mendeteksi Ollama di komputer manapun.
function permintaanHttp({ method = "GET", path, body, batasMs = 4000 }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: HOST_OLLAMA, port: PORT_OLLAMA, path, method, headers: body ? { "Content-Type": "application/json" } : {} },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, teks: data }));
      }
    );
    req.setTimeout(batasMs, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

/**
 * Cek apakah Ollama terpasang & jalan, dan kalau iya, ambil daftar model
 * yang sudah di-download user. Dipakai panel pengaturan AI di GUI.
 */
async function cekStatusOllama() {
  try {
    const res = await permintaanHttp({ path: "/api/tags" });
    if (res.status !== 200) {
      return { terhubung: false, pesan: `Ollama membalas tapi error (HTTP ${res.status}).` };
    }
    const data = JSON.parse(res.teks);
    const model = Array.isArray(data.models) ? data.models.map((m) => m.name) : [];
    return { terhubung: true, model };
  } catch (err) {
    // ECONNREFUSED (Ollama belum jalan), timeout (nyangkut), atau Ollama
    // memang belum terpasang sama sekali - semua ditangani sama: anggap
    // saja "belum terhubung", jangan bedakan pesan teknis ke user biasa.
    return {
      terhubung: false,
      pesan: "Tidak bisa terhubung ke Ollama. Pastikan Ollama sudah terpasang dan sedang berjalan.",
    };
  }
}

/**
 * Kirim satu prompt teks ke model Ollama yang dipilih, tunggu jawaban utuh
 * (tanpa streaming - lebih sederhana untuk Tahap 4b, cukup buat
 * fitur sekali-proses seperti parafrase/translate yang tidak terlalu
 * panjang). Melempar Error kalau gagal - pemanggil (IPC handler di
 * main.js) yang menangkap dan mengubahnya jadi {ok:false, pesan}.
 */
async function tanyaOllama(model, prompt, { batasMs = 120000 } = {}) {
  if (!model) throw new Error("Belum ada model AI yang dipilih di Pengaturan AI.");
  const res = await permintaanHttp({
    method: "POST",
    path: "/api/generate",
    body: JSON.stringify({ model, prompt, stream: false }),
    batasMs, // proses AI lokal bisa lambat di laptop biasa - batas lebih longgar dari cek status
  });
  if (res.status !== 200) {
    throw new Error(`Ollama error (HTTP ${res.status}): ${res.teks || "tidak ada detail"}`);
  }
  const data = JSON.parse(res.teks);
  return (data.response || "").trim();
}

module.exports = { cekStatusOllama, tanyaOllama };
