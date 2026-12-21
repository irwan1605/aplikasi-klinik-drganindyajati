import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { whatsappNumber } from "./invoice.mjs";

export function whatsappConfig(env = process.env) {
  const token = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phone = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const template = env.WHATSAPP_INVOICE_TEMPLATE?.trim();
  const language = env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "id";
  if (
    !token ||
    !phone ||
    !/^\d+$/.test(phone) ||
    !template ||
    !/^\w+$/.test(template) ||
    !/^\w+$/.test(language)
  )
    return null;
  return { token, phone, template, language };
}

export async function sendInvoice(visit, patient, config, request = fetch) {
  const to = whatsappNumber(patient.phone);
  if (
    !to ||
    patient.invoiceConsent !== to ||
    visit.patient !== patient.id ||
    visit.fee === undefined ||
    !visit.record
  )
    throw Error("INVALID_INVOICE");
  const { invoiceDocument } = await import("../app/inventory/invoice-pdf.mjs");
  const { default: pdf } = await import("pdfmake/build/pdfmake.js");
  const logo = await readFile(join(process.cwd(), "public", "Logo.png"));
  const doc = invoiceDocument(
    visit,
    patient,
    "data:image/png;base64," + logo.toString("base64"),
  );
  const bytes = await pdf.createPdf(doc).getBuffer();
  const filename = "Tagihan-Klinik-" + visit.id + ".pdf";
  const media = new FormData();
  media.append("messaging_product", "whatsapp");
  media.append("type", "application/pdf");
  media.append(
    "file",
    new Blob([bytes], { type: "application/pdf" }),
    filename,
  );
  const url = "https://graph.facebook.com/v25.0/" + config.phone;
  async function post(path, body, headers = {}) {
    const response = await request(url + path, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: { ...headers, Authorization: "Bearer " + config.token },
      body,
    });
    if (!response.ok) throw Error("WHATSAPP_REJECTED");
    return response.json();
  }
  const upload = await post("/media", media);
  if (!upload.id) throw Error("UPLOAD_FAILED");
  const result = await post(
    "/messages",
    JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: config.template,
        language: { code: config.language },
        components: [
          {
            type: "header",
            parameters: [
              { type: "document", document: { id: upload.id, filename } },
            ],
          },
        ],
      },
    }),
    { "Content-Type": "application/json" },
  );
  if (!result.messages?.[0]?.id) throw Error("UNCONFIRMED");
  return result.messages[0].id;
}
