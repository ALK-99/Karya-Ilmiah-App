/**
 * structureBuilder.js
 * Menentukan kerangka BAB default untuk tiap jenis karya ilmiah.
 * Ini cuma KERANGKA (skeleton) - isi tiap BAB diisi user/aplikasi nanti.
 */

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

function buatKerangka(jenis) {
  if (!JENIS_VALID.includes(jenis)) {
    throw new Error(
      `Jenis karya ilmiah "${jenis}" tidak dikenal. Pilihan valid: ${JENIS_VALID.join(", ")}`
    );
  }
  // deep copy supaya pemanggil bebas isi tanpa mengubah kerangka asli
  return KERANGKA[jenis].map((bab) => ({ ...bab, paragraf: [] }));
}

module.exports = { buatKerangka, JENIS_VALID };
