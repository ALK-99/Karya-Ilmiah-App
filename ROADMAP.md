# Roadmap - Ide Fitur Masa Depan (Versi Komersial)

> Catatan: file ini daftar **ide/rencana**, bukan janji atau jadwal pasti.
> Tahap yang sedang dikerjakan selalu gratis dan mengikuti aturan "BIAYA"
> di instruksi proyek (lihat project instructions). Daftar di bawah ini
> khusus untuk pertimbangan **kalau nanti aplikasi ini dikomersialkan**.

Status per fitur sudah disaring dengan prinsip: **tetap gratis selamanya
kalau memungkinkan; kalau tidak, cari alternatif gratis; kalau benar-benar
tidak ada jalan gratis di skala komersial, coret terang-terangan** (bukan
dipaksain pakai layanan berbayar diam-diam).

Legenda:
- ✅ Gratis penuh - bisa dibangun & dijalankan tanpa biaya infra sama sekali
- 🔁 Alternatif gratis - versi aslinya butuh biaya, tapi ada pengganti yang tetap gratis & tetap berguna
- ❌ Dieliminasi - tidak ada cara jujur membuatnya gratis selamanya di skala komersial

## 1. Kualitas tulisan akademik
| Fitur | Status | Catatan |
|---|---|---|
| Cek tata bahasa/ejaan ID & Arab | ✅ | Berbasis aturan (regex/kamus pola kesalahan), jalan lokal, tanpa API berbayar |
| Plagiarisme - bandingkan draft sendiri | ✅ | Bandingkan teks lokal di komputer sendiri |
| Plagiarisme - skala web/jurnal (ala Turnitin) | ❌ | Butuh database berbayar (Turnitin/iThenticate) |
| → Penggantinya | 🔁 | Kuota gratis Google Custom Search buat cek kutipan mencolok, dilabeli "cek dasar" bukan "anti-plagiarisme total" |
| Cek format kampus real-time | ✅ | Logika lokal, sama seperti validasi yang sudah ada |
| Saran struktur kalimat | ✅ | Aturan bahasa sederhana, lokal |

## 2. Manajemen sitasi & referensi
| Fitur | Status | Catatan |
|---|---|---|
| Impor sitasi via DOI | ✅ | CrossRef API resmi, gratis, tanpa kunci |
| Impor otomatis dari Google Scholar | ❌ | Tidak ada API resmi, scraping melanggar aturan mereka |
| → Penggantinya | 🔁 | User ekspor BibTeX/RIS dari Scholar sendiri, app tinggal baca filenya |
| Konversi gaya sitasi (APA/Chicago/dst) | ✅ | Standar terbuka CSL (dipakai Zotero/Mendeley), diproses lokal |
| Deteksi referensi "mati" | ✅ | Pencocokan teks lokal |

## 3. Kolaborasi
| Fitur | Status | Catatan |
|---|---|---|
| Komentar/revisi real-time (ala Google Docs) | ❌ | Server selalu-nyala + bandwidth = biaya yang membesar seiring pengguna |
| → Penggantinya | 🔁 | Model "paket revisi" - dosen buka file, komentar, kirim balik lewat email/drive pribadi |
| Riwayat versi draft | ✅ | Disimpan lokal, mirip git sederhana |
| Cloud sync lintas perangkat (server milik sendiri) | ❌ | Storage+bandwidth jadi mahal seiring jumlah pengguna |
| → Penggantinya | 🔁 | Simpan/buka draft dari folder Google Drive/OneDrive pribadi milik user sendiri |
| Backup otomatis terenkripsi | ✅ | Backup lokal/ke folder cloud pribadi user |
| Notifikasi progres ke dosen (real-time) | ❌ | Push infra + server trigger = biaya operasional berkelanjutan |
| → Penggantinya | 🔁 | App cek file terbaru saat dibuka (bukan push instan) |

## 4. Arab & multibahasa
| Fitur | Status | Catatan |
|---|---|---|
| Nahwu/sharaf checker dasar | ✅ | Kerja pengembangan lebih besar, tapi bukan biaya $ |
| Translit Arab↔Latin | ✅ | Algoritma/tabel terbuka, lokal |
| Template jurnal Arab tambahan | ✅ | Tinggal nambah file template |

## 5. Analisis data
| Fitur | Status | Catatan |
|---|---|---|
| Impor data kuesioner Excel → tabel/grafik | ✅ | Library baca Excel open-source, lokal |
| Impor dari Google Form | 🔁 | Google Sheets API gratis utk pemakaian wajar, perlu akal kuota kalau sangat populer |
| Uji statistik dasar + interpretasi otomatis | ✅ | Matematika murni + kalimat template, tanpa AI berbayar |

## 6. Manajemen & produktivitas
| Fitur | Status | Catatan |
|---|---|---|
| Pelacak target/progress per BAB | ✅ | Lokal |

## 7. Ekspor & kepatuhan institusi
| Fitur | Status | Catatan |
|---|---|---|
| Template kampus terverifikasi (B2B ke kampus) | ✅ | Infra gratis - justru ini sumber uang (kampus bayar lisensi, bukan kita bayar server) |
| Generate dokumen pendukung (lembar pengesahan, dll) | ✅ | Pola sama dengan mesin docx/pdf yang sudah ada |

## Ringkasan
Dari 23 ide: **18 bisa 100% gratis selamanya**, **5 punya pengganti gratis
yang lebih sederhana**, **3 ide "versi mewah" dicoret** (plagiarisme skala
web, kolaborasi real-time, cloud sync milik sendiri) - ketiganya tetap
punya pengganti yang berguna dan tetap gratis.

## Model bisnis
- **Gratis selamanya**: semua fitur Tahap 1-3 yang sedang dibangun sekarang (BAB, Gambar, Tabel, Lampiran, kutipan Ibid/Op.Cit, ekspor docx/pdf/pptx)
- **Berpotensi berbayar**: fitur di atas yang ✅/🔁 tapi butuh kerja pengembangan besar (nahwu/sharaf checker, analisis statistik, dsb) - bisa dijual sebagai modul tambahan meski infra-nya tetap gratis
- **B2B ke kampus**: lisensi template resmi terverifikasi per kampus
