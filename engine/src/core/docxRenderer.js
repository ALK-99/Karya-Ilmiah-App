const fs = require("fs");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  AlignmentType,
  LineRuleType,
  HeadingLevel,
  TableOfContents,
  StyleLevel,
  LeaderType,
  Footer,
  PageNumber,
  convertMillimetersToTwip,
} = require("docx");
const { estimatePageNumbers, estimatePageNumbersWith } = require("docx/layout");
const { buatPencatatKutipan, prosesTeksKutipan } = require("./kutipanHelper");
const { muatGambar, hitungUkuranTampil, kumpulkanGambar } = require("./gambarHelper");
const { kumpulkanTabel } = require("./tabelHelper");

const LABEL_JENIS = {
  skripsi: "SKRIPSI",
  tesis: "TESIS",
  disertasi: "DISERTASI",
  jurnal: "ARTIKEL JURNAL",
  makalah: "MAKALAH",
};

function cmToTwip(cm) {
  return convertMillimetersToTwip(cm * 10);
}

function perataanKeAlignment(perataan) {
  if (perataan === "justify") return AlignmentType.JUSTIFIED;
  if (perataan === "center") return AlignmentType.CENTER;
  return AlignmentType.LEFT;
}

/**
 * Render dokumen ke file .docx sesuai aturan template.
 * dataKarya = { judul, penulis, nim, institusi, bab: [{nomor, judul, paragraf:[...]}] }
 *
 * Catatan RTL (Arab): Word/LibreOffice PUNYA mesin bidi (bidirectional
 * text) sendiri yang lengkap - beda dengan PDF (lihat rtlLayout.js), di
 * sini kita TIDAK perlu membalik urutan kata secara manual. Cukup tandai
 * paragraf sebagai `bidirectional: true` + tiap run sebagai
 * `rightToLeft: true` dengan font untuk "complex script" (cs), dan Word
 * akan menyusun arah bacanya sendiri dengan benar - ini sudah dibuktikan
 * lewat konversi LibreOffice->PDF->tangkapan layar, bukan dugaan.
 */
async function renderDocx(dataKarya, template, outputPath) {
  const rtl = template.arahTeks === "rtl";
  const fontIsi = template.font.ukuranIsi * 2; // docx pakai half-point
  const fontJudulBab = template.font.ukuranJudulBab * 2;
  const alignment = perataanKeAlignment(template.perataan);

  const fontAsciiNama = template.font.nama;
  const fontCsNama = template.font.fontGantiOpenSource || template.font.nama;

  function propsFont(ukuran) {
    // color: "000000" WAJIB ditulis eksplisit - tanpa ini, paragraf yang
    // dikasih style "Heading1" (dipakai di judul BAB supaya Daftar Isi bisa
    // membacanya) ikut warna biru bawaan gaya Heading1 Word, bukan hitam
    // seperti teks akademik formal lainnya. Ketahuan lewat tangkapan layar
    // LibreOffice, bukan dugaan dari baca kode saja.
    if (rtl) {
      return {
        size: ukuran,
        sizeComplexScript: ukuran,
        rightToLeft: true,
        color: "000000",
        font: { cs: fontCsNama, hint: "cs" },
      };
    }
    return { size: ukuran, font: fontAsciiNama, color: "000000" };
  }

  function paragrafRtlAware(opsi) {
    return new Paragraph({ ...opsi, bidirectional: rtl || undefined });
  }

  const tahun = dataKarya.tahun || String(new Date().getFullYear());
  const labelJenis = LABEL_JENIS[dataKarya.jenis] || "";

  // Lebar konten halaman dalam pixel@96dpi (satuan yang dipakai ImageRun) -
  // kertas diasumsikan A4 (21cm), konsisten dengan semua template yang ada
  // saat ini. Dipakai untuk membatasi lebar tampil gambar maksimal.
  const lebarKontenPx =
    (21 - template.kertas.marginCm.kiri - template.kertas.marginCm.kanan) * (96 / 2.54);

  const semuaGambar = kumpulkanGambar(dataKarya.bab);
  const semuaTabel = kumpulkanTabel(dataKarya.bab);

  const children = [];

  // ---------- Halaman sampul ----------
  // Urutan baku karya ilmiah Indonesia: label jenis, judul, "Disusun oleh",
  // nama + NIM, institusi, tahun. Tiap bagian paragraf terpisah supaya rapi
  // kalau judul panjang dan harus turun baris sendiri.
  if (labelJenis) {
    children.push(
      paragrafRtlAware({
        alignment: AlignmentType.CENTER,
        spacing: { after: 600 },
        children: [new TextRun({ text: labelJenis, bold: true, ...propsFont(fontIsi) })],
      })
    );
  }
  children.push(
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      spacing: { after: 800 },
      children: [
        new TextRun({
          text: dataKarya.judul || "(Judul belum diisi)",
          bold: true,
          ...propsFont(fontJudulBab),
        }),
      ],
    }),
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      spacing: { before: 800 },
      children: [new TextRun({ text: rtl ? "إعداد:" : "Disusun oleh:", ...propsFont(fontIsi) })],
    }),
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${dataKarya.penulis || ""}${dataKarya.nim ? " (" + dataKarya.nim + ")" : ""}`,
          bold: true,
          ...propsFont(fontIsi),
        }),
      ],
    }),
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600 },
      children: [new TextRun({ text: dataKarya.institusi || "", ...propsFont(fontIsi) })],
    }),
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [new TextRun({ text: tahun, ...propsFont(fontIsi) })],
    })
  );

  // ---------- Daftar isi ----------
  // Dibangun dari paragraf BAB yang diberi gaya "Heading1" di bawah (lihat
  // loop BAB) - bukan ditulis manual, supaya nomor halamannya ikut dihitung
  // otomatis lewat estimator docx/layout (lihat opsi `pageNumbers` di bagian
  // Document paling bawah file ini), bukan placeholder kosong yang baru
  // terisi kalau dibuka di Word.
  children.push(
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      pageBreakBefore: true, // halaman daftar isi dimulai di halaman baru, bukan tahun di sampul
      spacing: { after: 400 },
      children: [new TextRun({ text: rtl ? "الفهرس" : "DAFTAR ISI", bold: true, ...propsFont(fontJudulBab) })],
    }),
    new TableOfContents(rtl ? "الفهرس" : "Daftar Isi", {
      hyperlink: true,
      headingStyleRange: "1-1",
      tabLeader: LeaderType.DOT,
    })
  );

  // ---------- Daftar Gambar ----------
  // Cuma ditampilkan kalau memang ada gambar di naskah (skripsi tanpa
  // gambar tidak perlu halaman kosong "Daftar Gambar"). Pakai paragraph
  // style KHUSUS "CaptionGambar" (didaftarkan di opsi `styles` Document di
  // bawah) + TableOfContents TERPISAH yang menyisir style itu lewat
  // `stylesWithLevels` (BUKAN headingStyleRange, supaya tidak ikut
  // menyedot judul BAB) - nomor halamannya tetap ASLI dari estimator
  // docx/layout yang sama dipakai Daftar Isi (estimator jalan sekali untuk
  // SELURUH dokumen, dipakai bersama oleh semua field TOC di dalamnya).
  if (semuaGambar.length > 0) {
    children.push(
      paragrafRtlAware({
        alignment: AlignmentType.CENTER,
        pageBreakBefore: true,
        spacing: { after: 400 },
        children: [
          new TextRun({
            text: rtl ? "قائمة الأشكال" : "DAFTAR GAMBAR",
            bold: true,
            ...propsFont(fontJudulBab),
          }),
        ],
      }),
      new TableOfContents(rtl ? "قائمة الأشكال" : "Daftar Gambar", {
        hyperlink: true,
        stylesWithLevels: [new StyleLevel("CaptionGambar", 1)],
        tabLeader: LeaderType.DOT,
      })
    );
  }

  // ---------- Daftar Tabel ----------
  // Sama persis polanya dgn Daftar Gambar di atas - style kustom
  // "CaptionTabel" tersendiri (BUKAN dipakai bareng "CaptionGambar") supaya
  // Daftar Gambar dan Daftar Tabel masing-masing cuma menyisir keterangan
  // miliknya sendiri, tidak saling bocor.
  if (semuaTabel.length > 0) {
    children.push(
      paragrafRtlAware({
        alignment: AlignmentType.CENTER,
        pageBreakBefore: true,
        spacing: { after: 400 },
        children: [
          new TextRun({
            text: rtl ? "قائمة الجداول" : "DAFTAR TABEL",
            bold: true,
            ...propsFont(fontJudulBab),
          }),
        ],
      }),
      new TableOfContents(rtl ? "قائمة الجداول" : "Daftar Tabel", {
        hyperlink: true,
        stylesWithLevels: [new StyleLevel("CaptionTabel", 1)],
        tabLeader: LeaderType.DOT,
      })
    );
  }

  // Satu pencatat kutipan utk SELURUH dokumen - lihat kutipanHelper.js utk
  // sintaks penanda [[kutip:...]] dan logika Ibid./Op.Cit./Daftar Pustaka.
  const pencatatKutipan = buatPencatatKutipan(template.sistemKutipan);
  const modeCatatanKaki = template.sistemKutipan !== "bodynote-apa";

  for (const [babIdx, bab] of dataKarya.bab.entries()) {
    children.push(
      paragrafRtlAware({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { before: 400, after: 200 },
        children: [
          new TextRun({
            text: [bab.nomor, bab.judul].filter(Boolean).join(rtl ? " - " : "\n"),
            bold: true,
            ...propsFont(fontJudulBab),
          }),
        ],
      })
    );

    const isiParagraf = bab.paragraf && bab.paragraf.length > 0
      ? bab.paragraf
      : ["(Isi BAB ini belum ditulis.)"];

    // Catatan kaki BAB ini (gaya "catatan akhir bab" - lihat kutipanHelper.js).
    const catatanBabIni = [];

    for (const teksAsli of isiParagraf) {
      const teks = modeCatatanKaki
        ? prosesTeksKutipan(teksAsli, pencatatKutipan, template.sistemKutipan, (nomor, teksCatatan) =>
            catatanBabIni.push({ nomor, teksCatatan })
          )
        : prosesTeksKutipan(teksAsli, pencatatKutipan, template.sistemKutipan);

      children.push(
        paragrafRtlAware({
          alignment: rtl ? AlignmentType.RIGHT : alignment,
          // lineRule AUTO wajib eksplisit: tanpa ini, versi docx yang
          // dipakai menafsirkan "line" sebagai tinggi PAS (bukan kelipatan
          // tinggi baris normal) - akibatnya untuk font besar (Arab, 18pt+)
          // dengan spasiBaris kecil (1x), antar baris jadi tumpang tindih.
          // Terbukti lewat pratinjau LibreOffice sebelum perbaikan ini.
          spacing: { line: template.spasiBaris * 240, lineRule: LineRuleType.AUTO, after: 120 },
          children: [new TextRun({ text: teks, ...propsFont(fontIsi) })],
        })
      );
    }

    if (catatanBabIni.length > 0) {
      children.push(
        paragrafRtlAware({
          alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          spacing: { before: 200 },
          border: { top: { style: "single", size: 4, space: 4, color: "999999" } },
          children: [
            new TextRun({ text: rtl ? "الهوامش:" : "Catatan Kaki:", bold: true, ...propsFont(fontIsi - 2) }),
          ],
        })
      );
      for (const c of catatanBabIni) {
        children.push(
          paragrafRtlAware({
            alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
            spacing: { after: 40 },
            children: [
              new TextRun({ text: `${c.nomor}. ${c.teksCatatan}`, ...propsFont(fontIsi - 2) }),
            ],
          })
        );
      }
    }

    // ---------- Gambar BAB ini ----------
    // Diletakkan setelah teks+catatan kaki BAB (bukan disisipkan di tengah
    // paragraf - data gambar dari GUI bukan penanda inline seperti kutipan,
    // melainkan daftar terpisah per BAB). Paragraf keterangan diberi style
    // "CaptionGambar" supaya ikut terdeteksi TableOfContents Daftar Gambar
    // di atas.
    if (bab.gambar && bab.gambar.length > 0) {
      bab.gambar.forEach((g, i) => {
        const labelG = `${babIdx + 1}.${i + 1}`;
        let dataGbr;
        try {
          dataGbr = muatGambar(g.file);
        } catch (e) {
          // Gagal baca SATU gambar tidak boleh menggagalkan SELURUH ekspor -
          // tampilkan sebagai teks peringatan di posisi gambar itu (warna
          // merah, BUKAN simbol "⚠" - lihat catatan serupa di pdfRenderer.js
          // soal glyph yang tidak didukung encoding font standar).
          children.push(
            // SENGAJA bukan paragrafRtlAware() - paragraf ini dipaksa TIDAK
            // bidi (walau dokumennya template Arab) karena isinya 100%
            // Latin/ASCII (pesan error path file). Sudah dicoba cuma memaksa
            // rightToLeft:false di level RUN (lewat propsFont override) tapi
            // tidak berpengaruh - cek file .docx mentah (unzip + baca XML)
            // membuktikan rtl run-nya memang berhasil jadi false, tapi
            // LibreOffice/Word TETAP menata ulang urutan kata ("[PERINGATAN]"
            // pindah ke akhir kalimat) karena itu mengikuti arah PARAGRAF
            // (<w:bidi/>), bukan properti run. Makanya paragrafnya sendiri
            // yang harus dibikin non-bidi, bukan cuma run-nya - ditemukan
            // lewat screenshot nyata + baca XML mentah, bukan dugaan. Lihat
            // juga catatan soal glyph "⚠" di pdfRenderer.js.
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({
                  text: `[PERINGATAN] ${e.message}`,
                  color: "B00000",
                  size: fontIsi - 2,
                }),
              ],
            })
          );
          return;
        }
        const { lebar, tinggi } = hitungUkuranTampil(dataGbr.lebarAsli, dataGbr.tinggiAsli, lebarKontenPx * 0.85, 420);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200 },
            children: [
              new ImageRun({
                type: dataGbr.tipe,
                data: dataGbr.buffer,
                transformation: { width: Math.round(lebar), height: Math.round(tinggi) },
              }),
            ],
          }),
          paragrafRtlAware({
            style: "CaptionGambar",
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 300 },
            children: [
              new TextRun({
                text: `${rtl ? "الشكل" : "Gambar"} ${labelG}: ${g.keterangan || ""}`,
                bold: true,
                ...propsFont(fontIsi - 2),
              }),
            ],
          })
        );
      });
    }

    // ---------- Tabel BAB ini ----------
    // Sama posisinya dgn Gambar (setelah teks+catatan kaki BAB, bukan
    // disisip di tengah paragraf). Lebar kolom dibagi RATA di antara lebar
    // konten halaman - cukup utk tabel data sederhana yg jadi target tahap
    // ini (bukan tabel kompleks dgn merge sel dsb).
    if (bab.tabel && bab.tabel.length > 0) {
      bab.tabel.forEach((t, i) => {
        const labelT = `${babIdx + 1}.${i + 1}`;
        const kolom = t.kolom || [];
        const baris = t.baris || [];
        if (kolom.length === 0) return; // tabel tanpa kolom = tidak valid, lewati diam-diam (GUI sudah mencegah ini)
        const lebarKolomTwip = Math.floor(cmToTwip(21 - template.kertas.marginCm.kiri - template.kertas.marginCm.kanan) / kolom.length);

        const buatSelParagraf = (teks, tebal) =>
          paragrafRtlAware({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ text: String(teks ?? ""), bold: !!tebal, ...propsFont(fontIsi - 2) })],
          });

        const barisHeader = new TableRow({
          tableHeader: true,
          children: kolom.map(
            (judulKolom) =>
              new TableCell({
                width: { size: lebarKolomTwip, type: WidthType.DXA },
                shading: { type: ShadingType.CLEAR, fill: "E8E3D8" },
                children: [buatSelParagraf(judulKolom, true)],
              })
          ),
        });
        const barisData = baris.map(
          (r) =>
            new TableRow({
              children: kolom.map(
                (_, kIdx) =>
                  new TableCell({
                    width: { size: lebarKolomTwip, type: WidthType.DXA },
                    children: [buatSelParagraf(r[kIdx], false)],
                  })
              ),
            })
        );

        children.push(
          new Paragraph({ spacing: { before: 200 }, children: [] }), // jarak kecil sebelum tabel
          new Table({
            rows: [barisHeader, ...barisData],
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: rtl,
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
              left: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
              right: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
              insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
              insideVertical: { style: BorderStyle.SINGLE, size: 2, color: "CCCCCC" },
            },
          }),
          paragrafRtlAware({
            style: "CaptionTabel",
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 300 },
            children: [
              new TextRun({
                text: `${rtl ? "الجدول" : "Tabel"} ${labelT}: ${t.keterangan || ""}`,
                bold: true,
                ...propsFont(fontIsi - 2),
              }),
            ],
          })
        );
      });
    }
  }

  // ---------- Daftar Pustaka (khusus mode bodynote-apa) ----------
  // Diberi style Heading1 juga, sama seperti judul BAB - TOC di atas
  // otomatis ikut mendaftarnya (tidak perlu logika tambahan, beda dengan
  // versi PDF yang harus mendaftarkan entri daftar isi secara manual).
  if (!modeCatatanKaki) {
    const pustaka = pencatatKutipan.daftarPustaka();
    children.push(
      paragrafRtlAware({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        alignment: AlignmentType.CENTER,
        spacing: { before: 400, after: 200 },
        children: [
          new TextRun({ text: rtl ? "المراجع" : "DAFTAR PUSTAKA", bold: true, ...propsFont(fontJudulBab) }),
        ],
      })
    );
    if (pustaka.length === 0) {
      children.push(
        paragrafRtlAware({
          alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          children: [
            new TextRun({
              text: rtl ? "(لا توجد مراجع بعد)" : "(Belum ada rujukan yang ditandai di naskah.)",
              ...propsFont(fontIsi),
            }),
          ],
        })
      );
    } else {
      for (const entri of pustaka) {
        children.push(
          paragrafRtlAware({
            alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
            indent: rtl ? { right: 480, hanging: 480 } : { left: 480, hanging: 480 },
            spacing: { after: 160 },
            children: [new TextRun({ text: entri, ...propsFont(fontIsi) })],
          })
        );
      }
    }
  }

  // Nomor halaman di daftar isi dihitung sendiri oleh docx/layout, meniru
  // cara Word menyusun halaman (lebar huruf, margin, spasi baris, dst) -
  // jadi SUDAH TERISI ANGKA ASLI begitu file dibuka, tidak perlu user
  // menekan F9 dulu. Untuk Times New Roman (template Indonesia) lebar
  // hurufnya ada di tabel bawaan docx -> estimasi presisi. Untuk Amiri
  // (template Arab, font custom yang tidak di-embed ke file) lebar
  // hurufnya TIDAK ada di tabel bawaan -> dipakai mode `guess: true`
  // supaya tetap mengisi angka (dengan sedikit dugaan) daripada berhenti
  // kosong. Ini keterbatasan jujur yang perlu diketahui: nomor halaman di
  // dokumen Arab bisa meleset 1-2 halaman dari tampilan asli di Word;
  // untuk dokumen Indonesia (font standar) semestinya pas persis.
  const estimatorHalaman = rtl ? estimatePageNumbersWith({ guess: true }) : estimatePageNumbers;

  const doc = new Document({
    features: { updateFields: true },
    pageNumbers: estimatorHalaman,
    // Style "CaptionGambar"/"CaptionTabel" didaftarkan di sini supaya
    // TableOfContents Daftar Gambar/Daftar Tabel di atas (yang menyisir
    // lewat stylesWithLevels) bisa menemukannya - tanpa style terdaftar,
    // Word tidak tahu style id ini valid dan field daftarnya akan kosong
    // saat dibuka.
    styles: {
      paragraphStyles: [
        {
          id: "CaptionGambar",
          name: "Caption Gambar",
          basedOn: "Normal",
          next: "Normal",
        },
        {
          id: "CaptionTabel",
          name: "Caption Tabel",
          basedOn: "Normal",
          next: "Normal",
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: cmToTwip(template.kertas.marginCm.atas),
              bottom: cmToTwip(template.kertas.marginCm.bawah),
              left: cmToTwip(template.kertas.marginCm.kiri),
              right: cmToTwip(template.kertas.marginCm.kanan),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              paragrafRtlAware({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: [PageNumber.CURRENT], ...propsFont(fontIsi - 4) })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outputPath, buffer);
  return outputPath;
}

module.exports = { renderDocx };
