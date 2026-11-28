const fs = require("fs");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  LineRuleType,
  convertMillimetersToTwip,
} = require("docx");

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
    if (rtl) {
      return {
        size: ukuran,
        sizeComplexScript: ukuran,
        rightToLeft: true,
        font: { cs: fontCsNama, hint: "cs" },
      };
    }
    return { size: ukuran, font: fontAsciiNama };
  }

  function paragrafRtlAware(opsi) {
    return new Paragraph({ ...opsi, bidirectional: rtl || undefined });
  }

  const children = [];

  // Halaman judul sederhana
  children.push(
    paragrafRtlAware({
      alignment: rtl ? AlignmentType.CENTER : AlignmentType.CENTER,
      spacing: { after: 400 },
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
      children: [
        new TextRun({
          text: `${dataKarya.penulis || ""} ${dataKarya.nim ? "(" + dataKarya.nim + ")" : ""}`,
          ...propsFont(fontIsi),
        }),
      ],
    }),
    paragrafRtlAware({
      alignment: AlignmentType.CENTER,
      spacing: { after: 800 },
      children: [
        new TextRun({
          text: dataKarya.institusi || "",
          ...propsFont(fontIsi),
        }),
      ],
    })
  );

  for (const bab of dataKarya.bab) {
    children.push(
      paragrafRtlAware({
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

    for (const teks of isiParagraf) {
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
  }

  const doc = new Document({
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
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outputPath, buffer);
  return outputPath;
}

module.exports = { renderDocx };
