/**
 * gambarHelper.js
 *
 * Bagian bersama (dipakai docxRenderer, pdfRenderer, pptxRenderer) untuk
 * fitur sisip gambar per BAB: baca file dari disk, validasi format,
 * hitung ukuran tampil proporsional, dan hitung nomor label "Gambar
 * {babKe}.{urutanDalamBab}" - konvensi akademik Indonesia (nomor BAB diikuti
 * nomor urut gambar DALAM bab itu, reset tiap ganti BAB), dipakai sama di
 * ketiga format ekspor supaya nomornya selalu konsisten.
 *
 * data gambar per BAB (dari GUI): bab.gambar = [{ file: "<path absolut>",
 * keterangan: "<teks caption>" }, ...]
 */

const fs = require("fs");
const path = require("path");
const { imageSize } = require("image-size");

// Cuma jpg/png - ini yang dijamin didukung KONSISTEN oleh ketiga library
// (docx, pdfkit, pptxgenjs) tanpa konversi tambahan. Format lain (webp,
// gif animasi, bmp, svg) SENGAJA ditolak di sini dengan pesan jelas,
// daripada diteruskan dan baru gagal/aneh di tengah proses ekspor.
const EKSTENSI_DIDUKUNG = { ".jpg": "jpg", ".jpeg": "jpg", ".png": "png" };

/**
 * Baca 1 file gambar dari disk + validasi. Melempar Error berbahasa
 * Indonesia yang jelas kalau gagal (file hilang/dipindah sejak dipilih di
 * GUI, atau formatnya bukan jpg/png) - dirancang supaya pesan ini bisa
 * langsung ditampilkan apa adanya ke user, bukan stack trace teknis.
 */
function muatGambar(pathFile) {
  if (!pathFile || !fs.existsSync(pathFile)) {
    throw new Error(
      `File gambar tidak ditemukan: "${pathFile || "(kosong)"}". ` +
        `Mungkin file sudah dipindah/dihapus sejak dipilih - coba pilih ulang gambarnya.`
    );
  }
  const ekstensi = path.extname(pathFile).toLowerCase();
  const tipe = EKSTENSI_DIDUKUNG[ekstensi];
  if (!tipe) {
    throw new Error(
      `Format gambar "${ekstensi || "(tanpa ekstensi)"}" belum didukung untuk "${pathFile}". ` +
        `Pakai file .jpg atau .png saja.`
    );
  }
  const buffer = fs.readFileSync(pathFile);
  let ukuran;
  try {
    ukuran = imageSize(buffer);
  } catch (e) {
    throw new Error(`Gagal membaca dimensi gambar "${pathFile}": ${e.message}`);
  }
  return { buffer, lebarAsli: ukuran.width, tinggiAsli: ukuran.height, tipe };
}

/**
 * Skala proporsional supaya muat di `lebarMaks` (dan `tinggiMaks` kalau
 * diberikan) - satuan BEBAS asal konsisten dgn pemanggil (pixel@96dpi utk
 * docx, point utk pdfkit, inch utk pptxgenjs). Gambar kecil TIDAK PERNAH
 * dibesarkan (supaya tidak pecah/blur), cuma dikecilkan kalau lebih besar
 * dari batas.
 */
function hitungUkuranTampil(lebarAsli, tinggiAsli, lebarMaks, tinggiMaks) {
  let lebar = lebarAsli;
  let tinggi = tinggiAsli;
  if (lebar > lebarMaks) {
    const skala = lebarMaks / lebar;
    lebar = lebarMaks;
    tinggi = tinggi * skala;
  }
  if (tinggiMaks && tinggi > tinggiMaks) {
    const skala = tinggiMaks / tinggi;
    tinggi = tinggiMaks;
    lebar = lebar * skala;
  }
  return { lebar, tinggi };
}

/**
 * Kumpulkan SEMUA gambar dari seluruh BAB jadi satu daftar urut (urutan
 * BAB, lalu urutan dalam BAB), masing-masing dikasih `label` nomor
 * "{babKe}.{urutanDalamBab}" - dipakai renderer utk mencetak keterangan DI
 * BAWAH tiap gambar DAN utk membangun halaman "Daftar Gambar" di akhir.
 * babKe selalu angka Arab (1,2,3,...) walau judul BAB-nya pakai angka Romawi
 * atau huruf Arab - ini konvensi baku penomoran gambar/tabel akademik.
 */
function kumpulkanGambar(babArray) {
  const daftar = [];
  (babArray || []).forEach((bab, babIdx) => {
    (bab.gambar || []).forEach((g, i) => {
      daftar.push({
        babIdx,
        label: `${babIdx + 1}.${i + 1}`,
        keterangan: g.keterangan || "",
        file: g.file,
      });
    });
  });
  return daftar;
}

module.exports = { muatGambar, hitungUkuranTampil, kumpulkanGambar };
