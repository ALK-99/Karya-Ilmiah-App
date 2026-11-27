# Tools Karya Ilmiah 1 in 5

Aplikasi desktop untuk membuat karya ilmiah (Skripsi, Tesis, Disertasi, Jurnal,
Makalah) dengan format akademik yang benar sesuai template kampus, lalu
ekspor langsung ke Word, PDF, dan PowerPoint.

**Status saat ini: Tahap 1 - Bahasa Indonesia.** Bahasa Arab dan Inggris
menyusul di tahap berikutnya.

## Struktur repo

- `engine/` - mesin inti (logic murni, tanpa tampilan): template format
  kampus, kerangka BAB per jenis karya ilmiah, dan renderer ke
  docx/pdf/pptx.
- `gui/` - aplikasi desktop (Electron) yang memanggil `engine/`.
- `.github/workflows/` - otomatisasi build & rilis lewat GitHub Actions.

## Menjalankan di komputer sendiri (mode development)

Butuh [Node.js](https://nodejs.org) versi 20 ke atas.

```bash
cd engine && npm install
cd ../gui && npm install
npm start
```

## Membuat rilis baru (otomatis lewat GitHub Actions)

Push sebuah tag berawalan `v` (mengikuti [Semantic Versioning](https://semver.org)),
misalnya:

```bash
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions akan otomatis:
1. Build aplikasi jadi `.exe` di runner Windows asli (jadi ikon & info versi
   tertanam dengan benar tanpa perlu Wine atau trik tambahan).
2. Membuat GitHub Release baru dengan nama tag tersebut.
3. Melampirkan installer (`ToolsKaryaIlmiah-Setup-x.y.z.exe`) dan versi
   portable (`ToolsKaryaIlmiah-Portable-x.y.z.exe`) ke Release itu.

Setiap push ke `main` juga otomatis diperiksa (`Cek Kompilasi & Uji Mesin`)
supaya kesalahan ketahuan sebelum sempat dirilis.

## Status template

| Template | Bahasa | Status |
|---|---|---|
| STAI Ali bin Abi Thalib Surabaya | Indonesia | **DRAFT** - belum diverifikasi dari buku pedoman resmi |
| Format umum APA Indonesia | Indonesia | Terverifikasi dari pedoman publik (UI, UMA) |
| STAI Ali bin Abi Thalib Surabaya (Skripsi) | Arab | Terverifikasi dari dokumen resmi kampus - belum aktif di GUI (menunggu Tahap 2) |
