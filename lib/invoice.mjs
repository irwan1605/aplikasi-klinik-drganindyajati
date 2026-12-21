import { procedureCost } from "./masters.mjs";
import { savedServices } from "./service-fees.mjs";
import { serviceCost } from "./inventory/prescription.mjs";

export function date(value) {
  if (!value) return "—";
  return new Date(value + "T12:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function invoiceGroups(v) {
  const procedures = v.record.procedures ?? [];
  const services = savedServices(v.record);
  const manual = serviceCost(v) - procedureCost(procedures);
  return [
    [
      "Layanan",
      services.length
        ? services
        : manual
          ? [{ name: "Biaya layanan", price: manual, qty: 1 }]
          : [],
    ],
    ["Tindakan", procedures],
    ["Obat", v.record.drugs ?? []],
  ];
}

export function whatsappNumber(phone) {
  const raw = String(phone ?? "")
    .trim()
    .replace(/[\s().-]/g, "");
  const number = raw.startsWith("+")
    ? raw.slice(1)
    : raw.replace(/^0/, "62").replace(/^8(?=\d{8,12}$)/, "628");
  return /^[1-9]\d{8,14}$/.test(number) ? number : "";
}
