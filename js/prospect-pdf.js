import { normalizeProspect, NOTE } from "./prospect-model.js";
const OWNER_NUMBER = "15610799202";

function drawLegalFooter(doc, { coverTemplate = false } = {}) {
  if (coverTemplate) {
    doc.setFillColor(255, 247, 239);
    doc.rect(10, 241, 190, 45, "F");
  } else {
    doc.setFillColor(235, 107, 13);
    doc.rect(0, 286, 210, 11, "F");
  }
  doc.setDrawColor(229, 133, 62);
  doc.setLineWidth(0.28);
  doc.line(13, 245, 197, 245);
  doc.setFillColor(8, 44, 68);
  doc.roundedRect(13, 247, 20, 6, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text("NOTA", 23, 251.2, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(39, 47, 54);
  const noteLines = doc.splitTextToSize(NOTE, 129);
  doc.text(noteLines, 13, 257, { lineHeightFactor: 1.14 });
  doc.setDrawColor(201, 119, 62);
  doc.setLineWidth(0.2);
  doc.roundedRect(148, 248, 49, 34, 2, 2, "S");
  doc.line(150, 272, 176, 272);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.3);
  doc.setTextColor(8, 44, 68);
  doc.text("FIRMA", 163, 278, { align: "center" });
  doc.rect(179, 251, 15, 21);
  doc.text("HUELLA", 186.5, 278, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(OWNER_NUMBER, 105, 292, { align: "center" });
}
// Constructor inyectable para reutilizar exactamente el mismo PDF en navegador y pruebas.
export function createProspectPdf(jsPDF, input, background, options = {}) {
  const p = normalizeProspect(input),
    doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  if (options.showAll) p.financed = "";
  const left = 13,
    width = 184,
    top = 65,
    bottom = 236;
  let y = top;
  const date = (s) => (s ? s.split("-").reverse().join("/") : "");
  function page() {
    doc.addImage(background, "PNG", 0, 0, 210, 297, "coco-base", "FAST");
    y = top;
  }
  function ensure(h) {
    if (y + h > bottom) {
      doc.addPage();
      page();
    }
  }
  function section(title) {
    ensure(15);
    doc.setFillColor(255, 236, 214);
    doc.setDrawColor(235, 174, 117);
    doc.setLineWidth(0.16);
    doc.rect(left, y, width, 6, "FD");
    doc.setTextColor(128, 65, 24);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(title, left + 2, y + 4);
    y += 6;
  }
  function row(cells) {
    const parts = cells.map(([label, value, weight = 1]) => ({
        label,
        value: String(value ?? ""),
        weight,
      })),
      total = parts.reduce((n, c) => n + c.weight, 0);
    for (const c of parts) {
      c.w = (width * c.weight) / total;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      c.lines = doc.splitTextToSize(c.value, c.w - 4);
    }
    let offset = 0;
    const count = Math.max(1, ...parts.map((c) => c.lines.length));
    const fullHeight = options.showAll ? 7.5 : Math.max(9.2, 5.5 + count * 3.4);
    if (fullHeight <= bottom - top) ensure(fullHeight);
    while (offset < count) {
      ensure(options.showAll ? 7.5 : 9.2);
      const capacity = Math.max(1, Math.floor((bottom - y - 5.6) / 3.5));
      const take = Math.min(count - offset, capacity),
        h = options.showAll ? 7.5 : Math.max(9.2, 5.5 + take * 3.4);
      let x = left;
      for (const c of parts) {
        doc.setDrawColor(234, 184, 139);
        doc.setLineWidth(0.13);
        doc.rect(x, y, c.w, h);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.3);
        doc.setTextColor(132, 86, 53);
        doc.text(c.label, x + 2, y + 3);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(36, 45, 52);
        const lines = c.lines.slice(offset, offset + take);
        if (!options.showAll || lines.some(Boolean))
          doc.text(lines.length ? lines : [" "], x + 2, y + 7);
        x += c.w;
      }
      y += h;
      offset += take;
      if (offset < count) {
        doc.addPage();
        page();
      }
    }
  }
  page();
  section("DATOS DEL CLIENTE");
  row([
    ["APELLIDOS Y NOMBRES", p.fullName, 3],
    ["DNI", p.dni],
  ]);
  row([
    ["ESTADO CIVIL", p.civilStatus],
    ["GÉNERO", p.gender],
    ["OCUPACIÓN", p.occupation, 2],
  ]);
  row([
    ["DIRECCIÓN", p.address, 2],
    ["DISTRITO", p.district],
    ["REFERENCIA", p.reference],
  ]);
  row([
    ["TELÉFONO", p.phone],
    ["EMAIL (OPCIONAL)", p.email, 2],
    ["EDAD", p.age],
    ["TIENE HIJOS", p.children],
  ]);
  row([
    ["MOTIVO DE LA COMPRA", p.purchaseReason, 2],
    ["PAGARÁ EN CONJUNTO", p.jointPurchase],
    ["NOMBRE DE LA OTRA PERSONA", p.jointName, 2],
  ]);
  section("DATOS DEL PROYECTO");
  row([
    ["PROYECTO", p.projectName, 2],
    ["TIPO DE INMUEBLE", p.projectType],
    ["METRAJE (m²)", p.area],
    ...(p.projectType === "Departamento" ? [["NIVEL", p.level]] : []),
  ]);
  row([["UBICACIÓN", p.location]]);
  section("MÉTODO DE PAGO: CONTADO, FRACCIONADO O FINANCIADO");
  row([
    ["PRECIO DEL INMUEBLE", p.price],
    ["MONEDA / MODALIDAD", [p.currency, p.paymentMethod].filter(Boolean).join(" / ")],
    ["T. CAMBIO / DÓLAR REF.", p.dollarRate],
    ["ENTIDAD BANCARIA", p.bank],
  ]);
  row([
    ["ABONO", p.deposit],
    ["SALDO", p.balance],
    ["COMPROMISO DE PAGO (DETALLE)", p.paymentCommitment, 2],
  ]);
  row([
    ["CUOTAS FRACCIONADAS", p.fractionCount],
    ["CUOTA", p.fractionAmount],
    ["FECHA DE INICIO DE PAGO", date(p.fractionStart), 2],
  ]);
  row([["COMPRA FINANCIADA", p.financed]]);
  if (p.financed === "Sí" || options.showAll)
    row([
      ["CUOTAS FINANCIADAS", p.financeCount],
      ["TEM / TEA", [p.rateType, p.rate ? p.rate + "%" : ""].filter(Boolean).join(" ")],
      ["CUOTA", p.financeAmount],
      ["FECHA DE INICIO DE PAGO", date(p.financeStart)],
    ]);
  section("¿CÓMO SE ENTERÓ DEL PROYECTO?");
  row([["CANALES SELECCIONADOS", p.channels.join("  /  ")]]);
  row([
    ["PROMOTOR", p.promoter],
    ["REFERIDO POR", p.referrer],
    ["VISITA DIRECTA / CITA", p.visitType],
  ]);
  row([
    ["LUGAR", p.issuePlace],
    ["FECHA", date(p.issueDate)],
    ["VIGENCIA DE SEPARACIÓN HASTA", date(p.separationUntil)],
  ]);
  row([["OBSERVACIÓN", p.observation]]);
  // La nota de la imagen base se reemplaza por una versión compacta y legible.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    drawLegalFooter(doc, { coverTemplate: true });
    doc.setFontSize(6);
    doc.setTextColor(100);
    doc.text(`${i} / ${pages}`, 197, 239, { align: "right" });
  }
  doc.setProperties({
    title: "Prospecto de inscripción · COCO Inmobiliaria",
    subject: "Ficha editable desde el CRM",
    creator: "COCO CRM",
  });
  return doc;
}
let templatePromise;
export async function buildProspectFile(prospect, code = "cliente") {
  const [{ jsPDF }, background] = await Promise.all([
    import("/vendor/jspdf.js"),
    (templatePromise ??= fetch("/public/prospectos/base-coco.png")
      .then(async (r) => {
        if (!r.ok) throw Error("No se pudo cargar la base del prospecto.");
        return new Uint8Array(await r.arrayBuffer());
      })
      .catch((e) => {
        templatePromise = null;
        throw e;
      })),
  ]);
  const doc = createProspectPdf(jsPDF, prospect, background);
  return new File(
    [doc.output("blob")],
    `Prospecto-COCO-${String(code).replace(/[^a-z0-9-]/gi, "_")}.pdf`,
    { type: "application/pdf" },
  );
}

export async function buildBlankProforma() {
  const [{ jsPDF }, response] = await Promise.all([
    import("/vendor/jspdf.js"),
    fetch("/public/prospectos/base-coco.png"),
  ]);
  if (!response.ok) throw Error("No se pudo cargar la base de la proforma.");
  const background = new Uint8Array(await response.arrayBuffer());
  const doc = createProspectPdf(jsPDF, {}, background, { showAll: true });
  return new File([doc.output("blob")], "Proforma-COCO-vacia.pdf", { type: "application/pdf" });
}

export function createQuickProformaPdf(jsPDF, values) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  function quickHeader() {
    doc.setFillColor(8, 44, 68);
    doc.rect(0, 0, 210, 43, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.text("COCO INMOBILIARIA", 14, 21);
    doc.setFontSize(11);
    doc.text("PROFORMA RÁPIDA", 14, 32);
  }
  quickHeader();
  let y = 52;
  const fractions = [values.fractionCount && `${values.fractionCount} cuotas`, values.fractionAmount && `de ${values.fractionAmount}`, values.fractionStart && `desde ${values.fractionStart.split("-").reverse().join("/")}`].filter(Boolean).join(" ");
  const fields = [
    ["Cliente", values.name], ["DNI", values.dni], ["Teléfono", values.phone],
    ["Proyecto", values.project], ["Tipo de inmueble", values.type],
    ["Ubicación", values.location], ["Metraje (m²)", values.area],
    ["Precio referencial", values.price], ["Inicial / abono", values.deposit],
    ["Modalidad de pago", values.payment], ["Observación", values.observation],
    ...(fractions ? [["Cuotas fraccionadas", fractions]] : []),
  ];
  for (const [label, value] of fields) {
    const lines = doc.splitTextToSize(String(value || " "), 113);
    const height = Math.max(12, 8 + lines.length * 3.5);
    if (y + height > 236) { doc.addPage(); quickHeader(); y = 52; }
    doc.setDrawColor(239, 211, 184);
    doc.setLineWidth(0.2);
    doc.roundedRect(14, y, 182, height, 2, 2, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(135, 70, 29);
    doc.text(label, 18, y + 8);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(28, 42, 51);
    doc.text(lines, 79, y + 8);
    y += height + 2;
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    drawLegalFooter(doc);
    doc.setFontSize(6);
    doc.setTextColor(100);
    doc.text(`${i} / ${pages}`, 197, 239, { align: "right" });
  }
  return doc;
}

export async function buildQuickProforma(values) {
  const { jsPDF } = await import("/vendor/jspdf.js");
  const doc = createQuickProformaPdf(jsPDF, values);
  return new File([doc.output("blob")], "Proforma-COCO-rapida.pdf", { type: "application/pdf" });
}
