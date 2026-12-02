/**
 * tabelHelper.js
 *
 * Bagian bersama (dipakai docxRenderer, pdfRenderer, pptxRenderer) untuk
 * fitur sisip tabel per BAB - mirip gambarHelper.js, tapi tabel tidak perlu
 * baca file dari disk (datanya diketik langsung di GUI lewat editor grid),
 * jadi cukup satu fungsi: kumpulkan + beri nomor label.
 *
 * data tabel per BAB (dari GUI): bab.tabel = [{ keterangan: "<teks caption>",
 * kolom: ["Header A", "Header B", ...], baris: [["r1c1","r1c2"], ...] }, ...]
 */

/**
 * Kumpulkan SEMUA tabel dari seluruh BAB jadi satu daftar urut (urutan BAB,
 * lalu urutan dalam BAB), masing-masing dikasih `label` nomor
 * "{babKe}.{urutanDalamBab}" - konvensi sama dengan Gambar (lihat
 * gambarHelper.js). Dipakai utk mencetak keterangan DI BAWAH tiap tabel DAN
 * utk membangun halaman "Daftar Tabel".
 */
function kumpulkanTabel(babArray) {
  const daftar = [];
  (babArray || []).forEach((bab, babIdx) => {
    (bab.tabel || []).forEach((t, i) => {
      daftar.push({
        babIdx,
        label: `${babIdx + 1}.${i + 1}`,
        keterangan: t.keterangan || "",
        kolom: t.kolom || [],
        baris: t.baris || [],
      });
    });
  });
  return daftar;
}

module.exports = { kumpulkanTabel };
