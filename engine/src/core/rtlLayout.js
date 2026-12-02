/**
 * rtlLayout.js
 *
 * KENAPA ADA: pdfkit (yang dipakai pdfRenderer.js) cuma tahu cara menaruh
 * glyph dari KIRI ke KANAN - dia tidak punya mesin "bidi" (bidirectional
 * text) seperti Word/PowerPoint. Kalau teks Arab langsung dikirim ke
 * doc.text(), hasilnya: huruf dalam satu kata tersambung BENAR (karena
 * fontkit yang membentuk huruf Arab sudah benar), tapi URUTAN KATA per
 * baris jadi TERBALIK (kata pertama kalimat malah nongol di ujung kiri).
 * Ini sudah dibuktikan lewat tangkapan layar nyata (pdftoppm), bukan
 * dugaan - lihat catatan di PR/commit terkait.
 *
 * Perbaikannya di sini: kita susun sendiri pembungkusan baris (secara
 * LOGIS/urutan baca dulu, supaya lebar tiap baris dihitung benar), lalu
 * tiap baris disusun ulang jadi "urutan visual" (kiri-ke-kanan) SEBELUM
 * dikirim ke pdfkit, dengan aturan:
 *   - kata yang mengandung huruf Arab: urutannya DIBALIK per baris
 *     (karena itu yang harus dibaca kanan-ke-kiri)
 *   - kata yang TIDAK mengandung huruf Arab (angka, kata Latin/Inggris)
 *     dikelompokkan jadi satu "runtun" dan urutan INTERNALnYA TIDAK
 *     dibalik (supaya "Tools Karya Ilmiah" tidak berubah jadi
 *     "Ilmiah Karya Tools"), cuma POSISI runtun itu yang ikut dibalik
 *     relatif terhadap runtun Arab di sekitarnya.
 *
 * ini BUKAN implementasi penuh algoritma Unicode Bidirectional (UAX #9) -
 * kasus rumit seperti angka di tengah kalimat yang butuh arah baca
 * campuran kompleks, atau tanda baca di perbatasan dua arah, bisa saja
 * meleset. Untuk teks akademik Arab wajar (kalimat + sesekali
 * istilah/angka Latin), hasilnya sudah terbukti benar lewat pengujian
 * visual nyata.
 *
 * CATATAN PENTING (dari percobaan yang GAGAL): sempat dicoba ganti
 * pendekatan di atas dengan "yang lebih resmi" - reshape ke Arabic
 * Presentation Forms (paket "arabic-reshaper") lalu balik urutan pakai
 * algoritma Unicode Bidirectional asli (paket "bidi-js"). Setelah
 * DICOBA DAN DIRENDER (bukan cuma dibaca kodenya), hasilnya malah
 * HANCUR - huruf jadi berantakan, bukan tersambung benar. Kesimpulan:
 * font Amiri yang dipakai di sini tidak (atau tidak lengkap) mendukung
 * blok Arabic Presentation Forms yang dihasilkan "arabic-reshaper", jadi
 * pendekatan reshape+bidi-js DIBATALKAN dan dikembalikan ke pendekatan
 * regex+pembalikan-kata di bawah ini, yang sudah terbukti bersih lewat
 * render+screenshot nyata. Paket "bidi-js" dan "arabic-reshaper" masih
 * ada di package.json tapi SENGAJA TIDAK DIPAKAI di sini - jangan
 * dipasang lagi ke file ini tanpa verifikasi visual ulang yang ketat.
 */

const RE_HURUF_ARAB = /[؀-ۿݐ-ݿ]/;

/** Susun ulang SATU baris (string, urutan logis/baca) jadi urutan visual kiri-ke-kanan. */
function susunVisualSatuBaris(teksBaris) {
  const kata = teksBaris.split(" ").filter((k) => k.length > 0);
  const runtun = [];
  for (const k of kata) {
    const kelas = RE_HURUF_ARAB.test(k) ? "arab" : "lain";
    const terakhir = runtun[runtun.length - 1];
    if (terakhir && terakhir.kelas === kelas) terakhir.kata.push(k);
    else runtun.push({ kelas, kata: [k] });
  }
  runtun.reverse();
  for (const r of runtun) {
    if (r.kelas === "arab") r.kata.reverse();
  }
  return runtun.map((r) => r.kata.join(" ")).join(" ");
}

/**
 * Pecah teks panjang (urutan logis/baca) jadi baris-baris yang muat di
 * `lebarTersedia`, diukur pakai font yang sedang aktif di `doc`.
 * Pemecahan dilakukan dalam urutan BACA (bukan visual) supaya perhitungan
 * lebar tiap baris tetap benar - urutan tidak memengaruhi total lebar.
 */
function pecahBarisLogis(doc, teks, lebarTersedia) {
  const kata = teks.split(/\s+/).filter((k) => k.length > 0);
  const baris = [];
  let sekarang = [];
  for (const k of kata) {
    const coba = [...sekarang, k].join(" ");
    if (sekarang.length > 0 && doc.widthOfString(coba) > lebarTersedia) {
      baris.push(sekarang.join(" "));
      sekarang = [k];
    } else {
      sekarang.push(k);
    }
  }
  if (sekarang.length > 0) baris.push(sekarang.join(" "));
  return baris;
}

/**
 * Tulis satu paragraf Arab (RTL) ke dokumen pdfkit, rata kanan, dengan
 * urutan kata per baris sudah benar. Font & ukuran harus sudah di-set
 * lewat doc.font(...).fontSize(...) SEBELUM memanggil fungsi ini.
 *
 * opt: { x, width, spasiBaris (kelipatan tinggi baris normal, default 1) }
 * Mengembalikan posisi Y setelah paragraf selesai ditulis.
 */
function tulisParagrafRtl(doc, teks, opt) {
  const { x, width, spasiBaris = 1 } = opt;
  const tinggiBaris = doc.currentLineHeight(true) * spasiBaris;
  const barisLogis = pecahBarisLogis(doc, teks, width);
  for (const b of barisLogis) {
    doc.text(susunVisualSatuBaris(b), x, doc.y, { width, align: "right", lineBreak: false });
    doc.y += tinggiBaris;
  }
  return doc.y;
}

/** Untuk teks SATU baris (judul, nama penulis, dst) yang cuma butuh urutan kata dibenarkan, tanpa perlu wrapping sendiri. */
function teksSatuBarisRtl(teks) {
  return susunVisualSatuBaris(teks);
}

/**
 * Tulis sebuah "caption" (keterangan Gambar/Tabel, dll) RATA TENGAH, yang
 * BOLEH lebih dari satu baris kalau teksnya panjang.
 *
 * KENAPA FUNGSI INI PERLU ADA SENDIRI (bukan cuma pakai teksSatuBarisRtl +
 * doc.text(..., {align:"center"})): teksSatuBarisRtl() cuma menyusun ulang
 * urutan kata utk SATU baris. Kalau hasilnya lalu diserahkan ke pdfkit dan
 * ternyata kepanjangan, PDFKIT SENDIRI yang akan memenggalnya jadi >1
 * baris - padahal pemenggalan itu terjadi PADA STRING YANG SUDAH DIBALIK
 * urutannya, bukan pada urutan baca asli. Hasilnya kata-kata jadi
 * berantakan/baris ganda dgn urutan salah. Ini SUDAH TERBUKTI lewat
 * tangkapan layar nyata (caption tabel edge-case di uji Arab, baris
 * "2.1: Tabel dengan sel kosong..."), bukan dugaan.
 *
 * Perbaikannya: kalau rtl, bungkus baris SENDIRI dulu di urutan BACA
 * (pakai pecahBarisLogis, yg menghitung lebar dgn benar krn belum
 * dibalik), BARU tiap baris hasil bungkusan itu dibalik urutan katanya
 * (teksSatuBarisRtl) dan ditulis satu-satu dgn lineBreak:false supaya
 * pdfkit tidak ikut membungkus ulang. Untuk non-rtl, teks Latin biasa
 * sudah aman dibungkus langsung oleh pdfkit (tidak ada masalah urutan
 * kata), jadi cukup doc.text biasa.
 *
 * Font & ukuran harus sudah di-set lewat doc.font(...).fontSize(...)
 * SEBELUM memanggil fungsi ini. opt: { rtl, x, width, spasiBaris }.
 * Mengembalikan posisi Y setelah caption selesai ditulis (dipakai kalau
 * perlu doc.y manual sesudahnya, meski kebanyakan pemanggil cukup lanjut
 * doc.moveDown()).
 */
function tulisCaptionTengah(doc, teks, opt) {
  const { rtl, x, width, spasiBaris = 1 } = opt;
  const tinggiBaris = doc.currentLineHeight(true) * spasiBaris;
  const barisLogis = rtl ? pecahBarisLogis(doc, teks, width) : [teks]; // non-rtl: cukup 1 "baris logis", pdfkit yg bungkus sendiri di bawah
  // Pindah halaman DULU kalau caption (bisa >1 baris) tidak akan muat di
  // sisa halaman sekarang - supaya baris-barisnya TIDAK TERPOTONG ke
  // halaman berikutnya di tengah caption yg sama. Sempat ketahuan lewat
  // tangkapan layar nyata: caption Arab 2-baris kepotong jadi baris
  // pertama di halaman N dan baris kedua "nyasar" sendirian di halaman
  // N+1, karena pengecekan muat/tidak sebelumnya cuma menghitung badan
  // tabel, bukan ikut menghitung tinggi caption di bawahnya.
  // Dikali 1.25 sbg jaga-jaga: doc.currentLineHeight() ternyata pernah
  // meleset tipis dari tinggi baris Arab (Amiri) yg sungguhan dirender,
  // sampai baris terakhir caption kepotong ke halaman berikutnya padahal
  // perkiraan tanpa jaga-jaga ini bilang "masih muat" - ketahuan lewat
  // tangkapan layar nyata, bukan dugaan.
  const tinggiEstimasi = rtl
    ? tinggiBaris * barisLogis.length * 1.25
    : doc.heightOfString(teks, { width, align: "center" }) * 1.1;
  if (doc.y + tinggiEstimasi > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
  }
  if (!rtl) {
    doc.text(teks, x, doc.y, { width, align: "center" });
    return doc.y;
  }
  for (const b of barisLogis) {
    doc.text(susunVisualSatuBaris(b), x, doc.y, { width, align: "center", lineBreak: false });
    doc.y += tinggiBaris;
  }
  return doc.y;
}

/**
 * Pecah+susun-ulang teks (urutan logis/baca) jadi daftar baris yang SUDAH
 * dalam urutan VISUAL (siap dikirim ke doc.text per baris), dipakai utk
 * judul baris Daftar Isi/Daftar Gambar/Daftar Tabel yang kadang kepanjangan
 * (lihat tulisBarisDaftarIsi() di pdfRenderer.js). Beda dgn
 * tulisCaptionTengah(): ini cuma MENGHITUNG baris-barisnya, tidak langsung
 * menulis - pemanggil yg atur posisi x/y tiap baris sendiri (karena baris
 * TOC juga perlu gambar titik-titik + nomor halaman di sampingnya).
 */
function bungkusRtlJadiBarisVisual(doc, teks, lebarTersedia) {
  return pecahBarisLogis(doc, teks, lebarTersedia).map(susunVisualSatuBaris);
}

module.exports = {
  tulisParagrafRtl,
  teksSatuBarisRtl,
  susunVisualSatuBaris,
  tulisCaptionTengah,
  bungkusRtlJadiBarisVisual,
};
