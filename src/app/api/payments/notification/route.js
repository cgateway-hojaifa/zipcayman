import { NextResponse } from "next/server";
import axios from "axios";
import { logErrorToDB } from "@/lib/errorLogger";
import {
  GATEWAY_SUCCESS_RESULT_CODE,
  PAYMENT_FREQUENCY_TYPE,
  PAYMENT_STATUS_FAILED,
  PAYMENT_STATUS_SUCCESS,
} from "@/constant";
import Payment from "@/models/Payment";
import fs from "fs";
import path from "path";

// Images shown in the notification email. Referenced by absolute URL because
// Brevo's v3 API has no Content-ID support: it drops the header on attachments,
// so `cid:` references never resolve and render as broken images.
const EMAIL_IMAGES = {
  logo: "zip-logo-email.png",
  successIcon: "check.png",
};

function emailImageUrl(file) {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  return `${base}/${file}`;
}

function formatDate(dateString) {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatCurrency(amount, currency = "KYD") {
  const formattedAmount = parseFloat(amount).toFixed(2);
  return `${currency} $${formattedAmount}`;
}

function detailRow(label, value) {
  return `
    <tr>
      <td style="padding:8px 0; color:#555;">${label}</td>
      <td style="padding:8px 0; text-align:right; font-weight:700;">${value}</td>
    </tr>
    `;
}

function generatePaymentSuccessHTML(paymentInfo) {
  const templatePath = path.join(
    process.cwd(),
    "src",
    "templates",
    "payment-success.html"
  );
  let htmlTemplate = fs.readFileSync(templatePath, "utf8");

  const customerName = [paymentInfo.first_name, paymentInfo.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const formattedAmount = formatCurrency(
    paymentInfo.amount,
    paymentInfo.currency
  );
  const formattedDate = formatDate(paymentInfo.updated_at || new Date());

  // Optional row: only rendered when the payment actually carries the value.
  const frequencyRow =
    paymentInfo.frequency === PAYMENT_FREQUENCY_TYPE.MONTHLY
      ? detailRow("Frequency", "Monthly")
      : "";

  htmlTemplate = htmlTemplate
    .replace(/{{customerName}}/g, customerName)
    .replace(/{{amount}}/g, formattedAmount)
    .replace(/{{date}}/g, formattedDate)
    .replace(/{{cardNumber}}/g, paymentInfo.card_number ?? "")
    .replace(/{{transactionId}}/g, paymentInfo.transaction_id ?? "")
    .replace(/{{email}}/g, paymentInfo.email ?? "")
    .replace(/{{frequencyRow}}/g, frequencyRow)
    .replace(/{{address}}/g, paymentInfo.address ?? "")
    .replace(/{{city}}/g, paymentInfo.city ?? "")
    .replace(/{{country}}/g, paymentInfo.country ?? "")
    .replace(/{{postalCode}}/g, paymentInfo.postal_code ?? "")
    .replace(/{{retRefnum}}/g, paymentInfo.ret_ref_num ?? "")
    .replace(/{{year}}/g, String(new Date().getFullYear()))
    .replace(/{{logoUrl}}/g, emailImageUrl(EMAIL_IMAGES.logo))
    .replace(/{{successIconUrl}}/g, emailImageUrl(EMAIL_IMAGES.successIcon));

  return htmlTemplate;
}

async function sendEmailWithBrevo(paymentInfo) {
  const apiKey = process.env.BREVO_API_KEY;
  const apiURL = process.env.BREVO_API_URL + "smtp/email";
  const fromEmail = process.env.MAIL_FROM_ADDRESS;
  const fromName = process.env.MAIL_FROM_NAME;
  const bccEmails = process.env.MAIL_BCC_ADDRESS
    ? process.env.MAIL_BCC_ADDRESS.split(",")
    : [];
  // MAIL_CC_NAME labels the CC recipient. It only applies when a single
  // address is configured: with a comma-separated list one shared display
  // name on every entry would be wrong.
  const ccName = process.env.MAIL_CC_NAME?.trim();
  const ccEmails = process.env.MAIL_CC_ADDRESS
    ? process.env.MAIL_CC_ADDRESS.split(",")
        .map((email) => email.trim())
        .filter(Boolean)
    : [];
  const toName =
    [paymentInfo.first_name, paymentInfo.last_name]
      .filter(Boolean)
      .join(" ")
      .trim() || "Valued Customer";
  const toEmail = paymentInfo.email;
  const emailHTML = generatePaymentSuccessHTML(paymentInfo);

  const payload = {
    sender: {
      name: fromName,
      email: fromEmail,
    },
    to: [
      {
        name: toName,
        email: toEmail,
      },
    ],
    ...(ccEmails.length > 0 && {
      cc: ccEmails.map((email) => ({
        email,
        ...(ccName && ccEmails.length === 1 && { name: ccName }),
      })),
    }),
    ...(bccEmails.length > 0 && {
      bcc: bccEmails.map((email) => ({
        email: email.trim(),
      })),
    }),
    subject: `Your Payment Has Been Successfully Received`,
    htmlContent: emailHTML,
  };

  try {
    await axios.post(apiURL, payload, {
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error(
      "Brevo email failed:",
      error?.response?.data || error.message
    );
    throw error;
  }
}

export async function POST(request) {
  let requestBodyJson;
  try {
    requestBodyJson = await request.json();

    const webhookPayload = {
      transactionId: requestBodyJson["transaction-id"],
      address: requestBodyJson.billing?.address1 || "",
      city: requestBodyJson.billing?.city || "",
      zip: requestBodyJson.billing?.zip || "",
      cardNumber: requestBodyJson.maskedPAN || "",
      amount: parseFloat(requestBodyJson.amount),
      currency: requestBodyJson.currency,
      resultCode: requestBodyJson["result-code"],
      authCode: requestBodyJson["authorization-code"] || "",
      subscriptionId: requestBodyJson["vault-sub-id"] || "",
      retRefnum: requestBodyJson.retRefnum || "",
      customerVaultId: requestBodyJson["customer-vault-id"] || "",
    };

    if (webhookPayload.resultCode === GATEWAY_SUCCESS_RESULT_CODE) {
      const payment = await Payment.findOne({
        where: { transaction_id: webhookPayload.transactionId },
      });

      if (!payment) {
        return NextResponse.json(
          { message: "Payment record not found." },
          { status: 404 }
        );
      }

      await payment.update({
        response: JSON.stringify(requestBodyJson),
        card_number: webhookPayload.cardNumber,
        amount: webhookPayload.amount,
        status: PAYMENT_STATUS_SUCCESS,
        updated_at: new Date(),
      });

      const paymentData = payment.toJSON();

      const emailPayload = {
        first_name: paymentData.first_name,
        last_name: paymentData.last_name,
        email: paymentData.email_address,
        address: paymentData.address,
        city: paymentData.city,
        country: paymentData.country,
        postal_code: paymentData.zip,
        amount: paymentData.amount,
        currency: paymentData.currency,
        transaction_id: paymentData.transaction_id,
        ret_ref_num: requestBodyJson.retRefnum,
        card_number: webhookPayload.cardNumber || paymentData.card_number,
        frequency: paymentData.frequency,
        updated_at: paymentData.updated_at,
      };

      // Payment already recorded as successful; confirmation email is a
      // side-effect and must not fail the webhook (gateway would retry).
      try {
        await sendEmailWithBrevo(emailPayload);
      } catch (emailError) {
        await logErrorToDB({
          error: emailError,
          url: request.url,
          requestData: requestBodyJson,
        });
      }

      return NextResponse.json(
        { message: "Payment successful" },
        { status: 200 }
      );
    }

    const payment = await Payment.findOne({
      where: { transaction_id: webhookPayload.transactionId },
    });

    if (payment) {
      await payment.update({
        response: JSON.stringify(requestBodyJson),
        status: PAYMENT_STATUS_FAILED,
        updated_at: new Date(),
      });
    }

    return NextResponse.json({ message: "Payment failed" }, { status: 200 });
  } catch (error) {
    await logErrorToDB({
      error,
      url: request.url,
      requestData: requestBodyJson,
    });

    return NextResponse.json(
      { message: "Internal server error processing notification." },
      { status: 500 }
    );
  }
}
