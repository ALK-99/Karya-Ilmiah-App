/**
 * structureBuilder.js
 * Menentukan kerangka BAB default untuk tiap jenis karya ilmiah.
 * Ini cuma KERANGKA (skeleton) - isi tiap BAB diisi user/aplikasi nanti.
 */

// Kerangka BAB Skripsi Bahasa Arab - diambil VERBATIM dari pedoman resmi
// "Pedoman Penulisan Skripsi Bahasa Arab, Prodi PBA, STAI Ali bin Abi Thalib
// Surabaya, 2013" (file PDF yang diserahkan Alkar), bagian B "BAGIAN UTAMA
// SKRIPSI": istilah bab di pedoman ini memakai "الفصل" (bukan "الباب"),
// jadi dipertahankan persis seperti aslinya, bukan tebakan.
const KERANGKA_SKRIPSI_AR = [
  { nomor: "الفصل الأول", judul: "مقدمة" },
  { nomor: "الفصل الثاني", judul: "الإطار النظري" },
  { nomor: "الفصل الثالث", judul: "منهجية البحث" },
  { nomor: "الفصل الرابع", judul: "عرض البيانات و تحليلها" },
  { nomor: "الفصل الخامس", judul: "الخاتمة" },
];

const KERANGKA = {
  makalah: [
    { nomor: "BAB I", judul: "PENDAHULUAN" },
    { nomor: "BAB II", judul: "PEMBAHASAN" },
    { nomor: "BAB III", judul: "PENUTUP" },
  ],
  skripsi: [
    { nomor: "BAB I", judul: "PENDAHULUAN" },
    { nomor: "BAB II", judul: "KAJIAN TEORI" },
    { nomor: "BAB III", judul: "METODE PENELITIAN" },
    { nomor: "BAB IV", judul: "HASIL DAN PEMBAHASAN" },
    { nomor: "BAB V", judul: "PENUTUP" },
  ],
  tesis: [
    { nomor: "BAB I", judul: "PENDAHULUAN" },
    { nomor: "BAB II", judul: "KAJIAN TEORI" },
    { nomor: "BAB III", judul: "METODE PENELITIAN" },
    { nomor: "BAB IV", judul: "HASIL DAN PEMBAHASAN" },
    { nomor: "BAB V", judul: "PENUTUP" },
  ],
  disertasi: [
    { nomor: "BAB I", judul: "PENDAHULUAN" },
    { nomor: "BAB II", judul: "KAJIAN TEORI" },
    { nomor: "BAB III", judul: "METODE PENELITIAN" },
    { nomor: "BAB IV", judul: "HASIL DAN PEMBAHASAN" },
    { nomor: "BAB V", judul: "PENUTUP" },
  ],
  jurnal: [
    { nomor: "", judul: "ABSTRAK" },
    { nomor: "", judul: "PENDAHULUAN" },
    { nomor: "", judul: "METODE" },
    { nomor: "", judul: "HASIL DAN PEMBAHASAN" },
    { nomor: "", judul: "KESIMPULAN" },
  ],
};

const JENIS_VALID = Object.keys(KERANGKA);

function buatKerangka(jenis, bahasa = "id") {
  if (!JENIS_VALID.includes(jenis)) {
    throw new Error(
      `Jenis karya ilmiah "${jenis}" tidak dikenal. Pilihan valid: ${JENIS_VALID.join(", ")}`
    );
  }
  if (bahasa === "ar") {
    if (jenis !== "skripsi") {
      throw new Error(
        `Kerangka Bahasa Arab untuk jenis "${jenis}" belum tersedia (pedoman resmi yang dipakai cuma mencakup Skripsi).`
      );
    }
    return KERANGKA_SKRIPSI_AR.map((bab) => ({ ...bab, paragraf: [] }));
  }
  // deep copy supaya pemanggil bebas isi tanpa mengubah kerangka asli
  return KERANGKA[jenis].map((bab) => ({ ...bab, paragraf: [] }));
}

module.exports = { buatKerangka, JENIS_VALID };
