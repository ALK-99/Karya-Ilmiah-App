const path = require("path");
const fs = require("fs");
const { muatTemplate } = require("./src/core/templateLoader");
const { buatKerangka } = require("./src/core/structureBuilder");
const { renderDocx } = require("./src/core/docxRenderer");
const { renderPdf } = require("./src/core/pdfRenderer");
const { renderPptx } = require("./src/core/pptxRenderer");

async function uji(templateId, jenis, bahasa = "id") {
  console.log(`\n=== Uji: template="${templateId}" jenis="${jenis}" bahasa="${bahasa}" ===`);
  const template = muatTemplate(templateId);
  const bab = buatKerangka(jenis, bahasa);

  const contohParagraf =
    bahasa === "ar"
      ? [
          "بسم الله الرحمن الرحيم، هذا نص تجريبي طويل باللغة العربية لاختبار محرك عرض PDF و Word و PowerPoint، مع أرقام مثل 123 و 456 وكلمة Tools Karya Ilmiah داخل الجملة، وذلك للتأكد من أن التفاف السطور واتجاه الكتابة من اليمين إلى اليسار يعملان بشكل صحيح دون كسر شكل الحروف المتصلة بعضها ببعض.",
          "فقرة ثانية قصيرة للتأكد من تناسق المسافة بين الفقرات.",
        ]
      : [
          "Ini adalah contoh paragraf pembuka untuk menguji apakah mesin bisa merender teks panjang dengan rata kiri-kanan (justify) tanpa error, termasuk ketika paragrafnya berisi banyak kalimat berurutan seperti ini.",
          "Paragraf kedua untuk memastikan spasi antar paragraf konsisten.",
        ];
  // isi contoh teks supaya tidak kosong-kosong amat - BAB pertama dan kedua
  // diberi paragraf berulang supaya dokumen jadi beberapa halaman (buat
  // menguji nomor halaman daftar isi beneran berubah, bukan cuma "1" semua).
  bab[0].paragraf = [...contohParagraf, ...contohParagraf, ...contohParagraf];
  if (bab[1]) bab[1].paragraf = [...contohParagraf, ...contohParagraf];

  // Tandai beberapa kalimat dengan penanda kutipan [[kutip:...]] - dipakai
  // menguji sistem footnote/Ibid/Op.Cit (stai-ali-id, stai-ali-ar) dan
  // bodynote-apa+Daftar Pustaka (umum-apa-id). Sengaja dibuat: rujukan #1
  // dipakai 2x BERTURUT-TURUT (harus jadi "Ibid"), lalu rujukan #2 beda,
  // lalu BALIK ke rujukan #1 lagi setelah diselingi (harus jadi "Op.Cit").
  if (bab[0].paragraf[0]) {
    bab[0].paragraf[0] += " [[kutip:Ahmad Fauzi|2019|Psikologi Pendidikan|45]]";
  }
  if (bab[0].paragraf[1]) {
    bab[0].paragraf[1] += " [[kutip:Ahmad Fauzi|2019|Psikologi Pendidikan|46]]";
  }
  if (bab[0].paragraf[2]) {
    bab[0].paragraf[2] += " [[kutip:Siti Aminah|2020|Metodologi Riset|12]]";
  }
  if (bab[1] && bab[1].paragraf[0]) {
    bab[1].paragraf[0] += " [[kutip:Ahmad Fauzi|2019|Psikologi Pendidikan|50]]";
  }

  // Uji fitur sisip gambar: BAB I dikasih 2 gambar (1 lanskap, 1 potret -
  // supaya terlihat skala proporsionalnya benar utk dua orientasi), BAB II
  // dikasih 1 gambar yg filenya SENGAJA tidak ada (uji pesan error gambar
  // hilang tidak menggagalkan seluruh ekspor).
  const asetDir = path.join(__dirname, "test-assets");
  bab[0].gambar = [
    { file: path.join(asetDir, "contoh1.png"), keterangan: bahasa === "ar" ? "رسم بياني توضيحي" : "Diagram alur penelitian" },
    { file: path.join(asetDir, "contoh2-potrait.jpg"), keterangan: bahasa === "ar" ? "صورة توضيحية عمودية" : "Dokumentasi kegiatan" },
  ];
  if (bab[1]) {
    bab[1].gambar = [{ file: path.join(asetDir, "tidak-ada.png"), keterangan: "Gambar yang sengaja hilang" }];
  }

  // Uji fitur sisip tabel: BAB I dikasih 1 tabel 3 kolom x 3 baris, BAB II
  // dikasih 1 tabel 2 kolom x 1 baris dengan SATU sel SENGAJA kosong (uji
  // tampilan sel kosong tidak merusak tabel) + 1 baris dengan JUMLAH SEL
  // LEBIH SEDIKIT dari jumlah kolom (uji data "cacat" dari GUI yang mungkin
  // belum lengkap diisi user, tidak boleh bikin renderer crash).
  bab[0].tabel = [
    {
      keterangan: bahasa === "ar" ? "نتائج الاستبيان" : "Hasil rekap kuesioner",
      kolom:
        bahasa === "ar" ? ["الرقم", "المؤشر", "النسبة"] : ["No", "Indikator", "Persentase"],
      baris: [
        ["1", bahasa === "ar" ? "الدافع للتعلم" : "Motivasi belajar", "82%"],
        ["2", bahasa === "ar" ? "الفهم" : "Pemahaman materi", "75%"],
        ["3", bahasa === "ar" ? "المشاركة" : "Keaktifan", "90%"],
      ],
    },
  ];
  if (bab[1]) {
    bab[1].tabel = [
      {
        keterangan: "Tabel dengan sel kosong dan baris tidak lengkap (uji ketahanan)",
        kolom: ["Kolom A", "Kolom B"],
        baris: [["Ada isi", ""], ["Cuma satu sel"]],
      },
    ];
  }

  const dataKarya = {
    judul:
      bahasa === "ar"
        ? `عنوان تجريبي - اختبار محرك قالب ${templateId}`
        : `Contoh Judul ${jenis.toUpperCase()} - Uji Mesin Template ${templateId}`,
    jenis,
    tahun: "2026",
    penulis: "Alkar",
    nim: "000000",
    institusi: "STAI Ali bin Abi Thalib Surabaya",
    bab,
  };

  const outDir = path.join(__dirname, "test-output");
  fs.mkdirSync(outDir, { recursive: true }); // folder ini sengaja tidak ikut di-commit (lihat .gitignore)
  const base = `${templateId}_${jenis}`;

  const docxPath = await renderDocx(dataKarya, template, path.join(outDir, `${base}.docx`));
  const pdfPath = await renderPdf(dataKarya, template, path.join(outDir, `${base}.pdf`));
  const pptxPath = await renderPptx(dataKarya, template, path.join(outDir, `${base}.pptx`));

  console.log("OK docx:", docxPath);
  console.log("OK pdf :", pdfPath);
  console.log("OK pptx:", pptxPath);
}

async function main() {
  try {
    await uji("stai-ali-id", "skripsi");
    await uji("umum-apa-id", "makalah");
    await uji("stai-ali-ar", "skripsi", "ar");

    // uji sengaja salah input - harus gagal dengan pesan jelas, bukan crash aneh
    try {
      buatKerangka("jenis-tidak-ada");
      console.error("GAGAL: seharusnya error tapi tidak error");
      process.exitCode = 1;
    } catch (e) {
      console.log("\nOK validasi jenis salah ditangkap dengan benar:", e.message);
    }

    try {
      muatTemplate("template-tidak-ada");
      console.error("GAGAL: seharusnya error tapi tidak error");
      process.exitCode = 1;
    } catch (e) {
      console.log("OK validasi template salah ditangkap dengan benar:", e.message);
    }

    console.log("\n=== SEMUA UJI SELESAI TANPA CRASH ===");
  } catch (err) {
    console.error("\n!!! ADA ERROR TAK TERDUGA !!!");
    console.error(err);
    process.exitCode = 1;
  }
}

main();
