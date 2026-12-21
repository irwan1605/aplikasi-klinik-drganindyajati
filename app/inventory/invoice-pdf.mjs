import pdfMake from "pdfmake/build/pdfmake.js";
import fonts from "pdfmake/build/vfs_fonts.js";
import { money } from "../../lib/clinic.mjs";
import { poliOf } from "../../lib/masters.mjs";
import { date, invoiceGroups } from "../../lib/invoice.mjs";

pdfMake.addVirtualFileSystem(fonts);
const navy = "#123f69",
  teal = "#005e65",
  ink = "#133752",
  line = "#c8d7e0";
const rule = (color, width = 1) => ({
  canvas: [
    {
      type: "line",
      x1: 0,
      y1: 0,
      x2: 521,
      y2: 0,
      lineColor: color,
      lineWidth: width,
    },
  ],
});
function field(label, value, width = "*", alignment = "left") {
  return {
    width,
    alignment,
    stack: [
      { text: label, color: "#49647a", fontSize: 9 },
      { text: value, bold: true, margin: [0, 2, 0, 0] },
    ],
  };
}
const info = (items) => ({
  columns: items,
  columnGap: 10,
  margin: [0, 0, 0, 10],
});
const signature = (name, caption) => ({
  width: 170,
  alignment: "center",
  stack: [
    { text: name, margin: [0, 0, 0, 45] },
    {
      canvas: [
        {
          type: "line",
          x1: 0,
          x2: 170,
          y1: 0,
          y2: 0,
          lineWidth: 0.6,
          lineColor: ink,
        },
      ],
    },
    { text: caption, margin: [0, 3, 0, 0], fontSize: 9 },
  ],
});

export function invoiceDocument(v, p, logo) {
  const headings = [
    "No.",
    "Rincian biaya",
    "Harga satuan",
    "Qty",
    "Satuan",
    "Subtotal",
  ];
  const align = ["center", "left", "right", "center", "left", "right"];
  const body = [
    headings.map((text, i) => ({
      text,
      alignment: align[i],
      bold: true,
      fontSize: 9,
      fillColor: navy,
      color: "white",
    })),
  ];
  let n = 0;
  for (const [title, rows] of invoiceGroups(v)) {
    body.push([
      {
        text: title,
        colSpan: 6,
        bold: true,
        color: teal,
        fillColor: "#e7f3f5",
      },
      {},
      {},
      {},
      {},
      {},
    ]);
    let sum = 0;
    for (const row of rows) {
      const qty = row.qty ?? 1,
        amount = qty * row.price;
      sum += amount;
      body.push(
        [
          ++n,
          row.name,
          money(row.price),
          qty,
          row.unit || "kali",
          money(amount),
        ].map((text, i) => ({ text: String(text), alignment: align[i] })),
      );
    }
    body.push([
      {
        text:
          (rows.length ? "Subtotal " : "Tidak ada biaya ") +
          title.toLowerCase(),
        colSpan: 5,
        bold: true,
        alignment: "right",
      },
      {},
      {},
      {},
      {},
      { text: money(sum), bold: true, alignment: "right" },
    ]);
  }
  return {
    pageSize: "A4",
    pageMargins: [37, 40, 37, 40],
    defaultStyle: { fontSize: 10, color: ink, lineHeight: 1.12 },
    info: { title: "Tagihan #" + v.id, author: "Klinik Gigi Drg. Anindyajati" },
    content: [
      {
        columns: [
          { image: logo, width: 98 },
          {
            width: "*",
            margin: [0, 14, 0, 0],
            stack: [
              {
                text: "Klinik Gigi Drg. Anindyajati",
                fontSize: 16,
                bold: true,
                color: navy,
              },
              { text: "Tagihan pembayaran pasien", color: navy, fontSize: 11 },
            ],
          },
          {
            width: 82,
            margin: [0, 16, 0, 0],
            alignment: "right",
            stack: [
              { text: "No. tagihan", fontSize: 9 },
              { text: "#" + v.id, fontSize: 15, bold: true },
            ],
          },
        ],
        columnGap: 13,
        margin: [0, 0, 0, 8],
      },
      rule(navy, 2),
      {
        margin: [0, 15, 0, 5],
        stack: [
          info([
            field("Nama pasien", p.name, 209),
            field("No. rekam medis", "RM-" + p.id, 139),
            field("Tanggal pemeriksaan", date(v.record.examDate ?? v.date)),
          ]),
          info([
            field("Dokter", v.doctor, 209),
            field("Poli", poliOf(v), 139),
            field("Status pembayaran", v.paid ? "Lunas" : "Belum lunas"),
          ]),
        ],
      },
      {
        fontSize: 9.5,
        table: {
          widths: [26, "*", 94, 30, 53, 99],
          headerRows: 1,
          dontBreakRows: true,
          body,
        },
        layout: {
          hLineWidth: () => 0.55,
          vLineWidth: () => 0,
          hLineColor: () => line,
          paddingLeft: () => 5,
          paddingRight: () => 5,
          paddingTop: () => 5,
          paddingBottom: () => 5,
        },
      },
      {
        unbreakable: true,
        margin: [0, 11, 0, 0],
        stack: [
          {
            table: {
              widths: ["*", "*"],
              body: [
                [
                  { text: "Total pembayaran", bold: true, fontSize: 12 },
                  {
                    text: money(v.fee),
                    color: teal,
                    bold: true,
                    fontSize: 14,
                    alignment: "right",
                  },
                ],
              ],
            },
            layout: {
              fillColor: () => "#e5f4f1",
              hLineWidth: () => 1,
              hLineColor: () => teal,
              vLineWidth: () => 0,
              paddingTop: () => 8,
              paddingBottom: () => 8,
              paddingLeft: () => 8,
              paddingRight: () => 8,
            },
          },
          {
            margin: [8, 10, 8, 6],
            columns: [
              field("Metode pembayaran", v.paid || "—", 201),
              field("Tanggal pembayaran", date(v.paidOn), 140),
              field("Sisa tagihan", money(v.paid ? 0 : v.fee), "*", "right"),
            ],
            columnGap: 10,
          },
          rule(line, 0.6),
          {
            columns: [
              signature("Pasien", p.name),
              { width: "*", text: "" },
              signature("Petugas kasir", "Nama dan tanda tangan"),
            ],
            margin: [22, 15, 22, 0],
          },
        ],
      },
    ],
  };
}

export async function invoiceFile(visit, patient) {
  const image = new Image();
  image.src = "/Logo.png";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = Math.round((480 * image.naturalHeight) / image.naturalWidth);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const doc = invoiceDocument(visit, patient, canvas.toDataURL("image/png"));
  const blob = await pdfMake.createPdf(doc).getBlob();
  return new File([blob], "Tagihan-Klinik-" + visit.id + ".pdf", {
    type: "application/pdf",
  });
}
