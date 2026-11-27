const fs = require("fs");
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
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
 */
async function renderDocx(dataKarya, template, outputPath) {
  const fontIsi = template.font.ukuranIsi * 2; // docx pakai half-point
  const fontJudulBab = template.font.ukuranJudulBab * 2;
  const alignment = perataanKeAlignment(template.perataan);

  const children = [];

  // Halaman judul sederhana
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [
        new TextRun({
          text: dataKarya.judul || "(Judul belum diisi)",
          bold: true,
          size: fontJudulBab,
          font: template.font.nama,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${dataKarya.penulis || ""} ${dataKarya.nim ? "(" + dataKarya.nim + ")" : ""}`,
          size: fontIsi,
          font: template.font.nama,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 800 },
      children: [
        new TextRun({
          text: dataKarya.institusi || "",
          size: fontIsi,
          font: template.font.nama,
        }),
      ],
    })
  );

  for (const bab of dataKarya.bab) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 400, after: 200 },
        children: [
          new TextRun({
            text: [bab.nomor, bab.judul].filter(Boolean).join("\n"),
            bold: true,
            size: fontJudulBab,
            font: template.font.nama,
          }),
        ],
      })
    );

    const isiParagraf = bab.paragraf && bab.paragraf.length > 0
      ? bab.paragraf
      : ["(Isi BAB ini belum ditulis.)"];

    for (const teks of isiParagraf) {
      children.push(
        new Paragraph({
          alignment,
          spacing: { line: template.spasiBaris * 240, after: 120 },
          children: [new TextRun({ text: teks, size: fontIsi, font: template.font.nama })],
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
