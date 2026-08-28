import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export function formatTransactionDate() {
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 2000);

  const year = futureDate.getFullYear();
  const month = String(futureDate.getMonth() + 1).padStart(2, "0");
  const day = String(futureDate.getDate()).padStart(2, "0");
  const hours = String(futureDate.getHours()).padStart(2, "0");
  const minutes = String(futureDate.getMinutes()).padStart(2, "0");
  const seconds = String(futureDate.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export async function generateContractPDF(contractDetails) {
  const pdfDoc = await PDFDocument.create();
  let page = pdfDoc.addPage();
  const { height } = page.getSize();

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = 11;
  const margin = 50;
  let yPosition = height - margin;

  const drawLineItem = (label, value, currentY, customFontSize = fontSize) => {
    let newY = currentY - (customFontSize + 4);

    page.drawText(`${label}: ${value || "N/A"}`, {
      x: margin,
      y: newY,
      font,
      size: customFontSize,
      color: rgb(0, 0, 0),
    });

    return newY;
  };

  // Title
  page.drawText(`Subscription Contract - ID: ${contractDetails.id}`, {
    x: margin,
    y: yPosition,
    font,
    size: fontSize + 4,
    color: rgb(0, 0, 0),
  });

  yPosition -= fontSize + 4 + 10;

  const fullName = `${contractDetails.first_name} ${contractDetails.last_name}`;

  // Field map for dynamic line items
  const fields = [
    ["Personal Name", fullName],
    ["Email Address", contractDetails.email_address],
    ["Phone", contractDetails?.phone ?? "N/A"],
    ["Address", contractDetails.address],
    ["City", contractDetails.city],
    ["ZIP Code", contractDetails.zip],
    ["Country", contractDetails.country],
    ["Card Number (Masked)", contractDetails.card_number],
    ["Expiry Month", contractDetails.exp_date.substring(0, 2)],
    ["Expiry Year", "20" + contractDetails.exp_date.substring(2, 4)],
    ["Signed At", new Date(contractDetails.created_at)],
    ["Signature", "Provided (On File)"],
  ];

  for (const [label, value] of fields) {
    yPosition = drawLineItem(label, value, yPosition);
  }

  // Closing note
  yPosition -= (fontSize + 4) * 2;
  page.drawText("Thank you for your subscription.", {
    x: margin,
    y: yPosition,
    font,
    size: fontSize,
    color: rgb(0.2, 0.2, 0.2),
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
