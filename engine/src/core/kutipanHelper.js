// ---------- Sistem kutipan/catatan kaki ----------
// Cara pakai (ditulis LANGSUNG di kotak isi paragraf, tidak perlu tombol
// atau form baru): sisipkan penanda ini di titik kalimat yang butuh rujukan:
//
//   [[kutip:Nama Penulis|Tahun|Judul Sumber|Halaman]]
//
// Contoh: "Menurut teori ini, motivasi belajar dipengaruhi lingkungan
// [[kutip:Ahmad Fauzi|2019|Psikologi Pendidikan|45]]."
//
// Mesin ini menggantinya otomatis sesuai gaya kutipan template:
// - "footnote" / "footnote-arab" (STAI Ali): jadi penanda nomor "[1]" di
//   kalimat, dengan daftar catatan kaki lengkap di akhir tiap BAB (gaya
//   "catatan akhir bab" - bukan persis di dasar tiap halaman seperti Word,
//   tapi konvensi akademik yang sama sahnya, dan jauh lebih bisa diandalkan
//   untuk dihasilkan otomatis oleh mesin ketimbang menghitung dasar setiap
//   halaman satu-satu. Ini KETERBATASAN YANG DISADARI, bukan disembunyikan).
//   Rujukan yang SAMA PERSIS (penulis+judul) dengan catatan SEBELUMNYA
//   otomatis disingkat "Ibid." (kalau catatan sebelumnya persis itu juga)
//   atau "Op. Cit." (kalau pernah dirujuk tapi sudah diselingi rujukan
//   lain) - sesuai konvensi karya ilmiah baku.
// - "bodynote-apa" (format umum APA): jadi "(Nama Penulis, Tahun)" LANGSUNG
//   di kalimat (gaya bodynote APA, tidak perlu catatan kaki terpisah), dan
//   otomatis dikumpulkan jadi "DAFTAR PUSTAKA" di halaman akhir dokumen,
//   diurutkan alfabet.

const POLA_KUTIP = /\[\[kutip:([^|\]]*)\|([^|\]]*)\|([^|\]]*)\|([^|\]]*)\]\]/g;

/**
 * Pecah satu string paragraf jadi urutan segmen { tipe: "teks", isi } dan
 * { tipe: "kutip", penulis, tahun, sumber, halaman } - supaya renderer bisa
 * menyisipkan kutipan PERSIS di tengah kalimat, bukan cuma di akhir paragraf.
 */
function pisahSegmenKutipan(teks) {
  const segmen = [];
  let terakhir = 0;
  POLA_KUTIP.lastIndex = 0;
  let m;
  while ((m = POLA_KUTIP.exec(teks || "")) !== null) {
    if (m.index > terakhir) segmen.push({ tipe: "teks", isi: teks.slice(terakhir, m.index) });
    segmen.push({
      tipe: "kutip",
      penulis: m[1].trim(),
      tahun: m[2].trim(),
      sumber: m[3].trim(),
      halaman: m[4].trim(),
    });
    terakhir = POLA_KUTIP.lastIndex;
  }
  if (terakhir < (teks || "").length) segmen.push({ tipe: "teks", isi: teks.slice(terakhir) });
  if (segmen.length === 0) segmen.push({ tipe: "teks", isi: teks || "" });
  return segmen;
}

/** Ada tidaknya minimal satu penanda kutipan di suatu teks (dipakai sebelum parsing penuh, cepat). */
function adaKutipan(teks) {
  POLA_KUTIP.lastIndex = 0;
  return POLA_KUTIP.test(teks || "");
}

const ISTILAH = {
  footnote: { ibid: "Ibid.", opcit: "Op. Cit.", hlm: "hlm." },
  "footnote-arab": { ibid: "المرجع نفسه", opcit: "مرجع سابق", hlm: "ص." },
};

/**
 * Pencatat kutipan sepanjang satu dokumen (nomor urut global + logika
 * Ibid./Op.Cit. berdasarkan rujukan TERAKHIR yang dicatat, persis aturan
 * catatan kaki akademik baku).
 */
function buatPencatatKutipan(sistemKutipan) {
  const istilah = ISTILAH[sistemKutipan] || ISTILAH.footnote;
  let nomorBerjalan = 0;
  let kutipanTerakhirKey = null;
  const pernahDipakai = new Set();
  const semuaEntri = []; // utk daftar pustaka APA

  function kunci(k) {
    return `${k.penulis}||${k.sumber}`;
  }

  /** Dipakai utk mode footnote: kembalikan { nomor, teksCatatan }. */
  function catatFootnote(k) {
    nomorBerjalan += 1;
    const key = kunci(k);
    let teksCatatan;
    if (kutipanTerakhirKey === key) {
      teksCatatan = k.halaman ? `${istilah.ibid} ${istilah.hlm} ${k.halaman}.` : `${istilah.ibid}`;
    } else if (pernahDipakai.has(key)) {
      teksCatatan = `${k.penulis}, ${istilah.opcit}${k.halaman ? `, ${istilah.hlm} ${k.halaman}` : ""}.`;
    } else {
      teksCatatan = `${k.penulis}. ${k.sumber}${k.tahun ? ` (${k.tahun})` : ""}${
        k.halaman ? `, ${istilah.hlm} ${k.halaman}` : ""
      }.`;
    }
    pernahDipakai.add(key);
    kutipanTerakhirKey = key;
    semuaEntri.push(k);
    return { nomor: nomorBerjalan, teksCatatan };
  }

  /** Dipakai utk mode bodynote-apa: kembalikan teks inline "(Penulis, Tahun)". */
  function catatBodynote(k) {
    semuaEntri.push(k);
    return k.tahun ? `(${k.penulis}, ${k.tahun})` : `(${k.penulis})`;
  }

  /** Daftar Pustaka APA: unik per (penulis+sumber), diurutkan alfabet nama penulis. */
  function daftarPustaka() {
    const unik = new Map();
    for (const e of semuaEntri) unik.set(kunci(e), e);
    return [...unik.values()]
      .sort((a, b) => a.penulis.localeCompare(b.penulis, "id"))
      .map((e) => `${e.penulis}. (${e.tahun || "t.t."}). ${e.sumber}.`);
  }

  return { catatFootnote, catatBodynote, daftarPustaka };
}

/**
 * Fungsi utama dipakai tiap renderer: ganti SEMUA penanda [[kutip:...]] di
 * satu string paragraf jadi teks akhirnya ("[1]" utk mode footnote, atau
 * "(Penulis, Tahun)" utk mode bodynote-apa) - hasilnya string BIASA yang
 * bisa langsung dilempar ke fungsi render teks yang sudah ada (doc.text,
 * tulisParagrafRtl, dst) TANPA perubahan apa pun di situ. Kalau mode
 * footnote, `tampungCatatan(nomor, teksCatatan)` dipanggil utk tiap
 * kutipan ditemukan - pemanggil (renderer) yang menentukan taruh di mana
 * (akhir BAB, akhir dokumen, dst).
 */
function prosesTeksKutipan(teks, pencatat, sistemKutipan, tampungCatatan) {
  const modeBodynote = sistemKutipan === "bodynote-apa";
  return (teks || "").replace(POLA_KUTIP, (_, penulis, tahun, sumber, halaman) => {
    const k = { penulis: penulis.trim(), tahun: tahun.trim(), sumber: sumber.trim(), halaman: halaman.trim() };
    if (modeBodynote) return pencatat.catatBodynote(k);
    const { nomor, teksCatatan } = pencatat.catatFootnote(k);
    if (typeof tampungCatatan === "function") tampungCatatan(nomor, teksCatatan);
    return `[${nomor}]`;
  });
}

module.exports = { pisahSegmenKutipan, adaKutipan, buatPencatatKutipan, prosesTeksKutipan, POLA_KUTIP };
