import { NextResponse } from "next/server";
import axios from "axios";
import { logErrorToDB } from "@/lib/errorLogger";
import { PAYMENT_FREQUENCY_TYPE, PAYMENT_STATUS_PENDING } from "@/constant";
import { formatCardDate } from "./utils";
import Payment from "@/models/Payment";
import { getIpAddress } from "@/lib/getIpAddress";
import BlockedIP from "@/models/BlockedIP";

async function verifyRecaptchaToken(token, clientIP) {
  const secret = process.env.HCAPTCHA_SECRET_KEY;
  if (!secret) return { valid: true };
  if (!token) return { valid: false };
  try {
    const { data } = await axios.post(
      "https://api.hcaptcha.com/siteverify",
      new URLSearchParams({
        secret,
        response: token,
        ...(clientIP && { remoteip: clientIP }),
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );
    return { valid: data.success === true, errorCodes: data["error-codes"] || [] };
  } catch (err) {
    console.error("hCaptcha verify error:", err);
    return { valid: false };
  }
}

async function handleGatewayPayment(paymentInputData) {
  const gatewayApiUrl = `${process.env.GATEWAY_API_URL}/three-step`;
  const gatewayApiKey = process.env.GATEWAY_API_KEY;
  const gatewayUsername = process.env.GATEWAY_USERNAME;
  const gatewayPassword = process.env.GATEWAY_PASSWORD;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  const basicAuthToken = Buffer.from(
    `${gatewayUsername}:${gatewayPassword}`
  ).toString("base64");

  const gatewayPayload = {
    "api-key": gatewayApiKey,
    returnUrl: appUrl + "/finalize-payment",
    notificationUrl: appUrl + "/api/payments/notification",
    amount: parseFloat(paymentInputData.amount),
    currency: paymentInputData.currency,
    firstName: paymentInputData.firstName,
    lastName: paymentInputData.lastName,
    email: paymentInputData.emailAddress,
    street1: paymentInputData.address,
    city: paymentInputData.city,
    country: paymentInputData.country,
    zip: paymentInputData.zip
  };

  const sendingPayload = {};

  if (paymentInputData.frequency === PAYMENT_FREQUENCY_TYPE.MONTHLY) {
    gatewayPayload.frequencyindays = 30; // Monthly frequency
    sendingPayload.subscribe = gatewayPayload;
  } else {
    sendingPayload.sale = gatewayPayload;
  }

  try {
    const { data } = await axios.post(gatewayApiUrl, sendingPayload, {
      headers: {
        Authorization: `Basic ${basicAuthToken}`,
      },
    });

    return data;
  } catch (error) {
    console.log("====>error?.message", error?.message);
    throw new Error("Failed to create payment");
  }
}

export async function POST(request) {
  let paymentRecord;
  let paymentInputData;

  try {
    paymentInputData = await request.json();

    const clientIP = getIpAddress(request);

    // Check if IP is blocked
    const blocked = await BlockedIP.findOne({
      where: { ip: clientIP },
    });

    if (blocked) {
      throw new Error("Security Error");
    }

    if (process.env.HCAPTCHA_SECRET_KEY) {
      const recaptchaToken = paymentInputData.recaptchaToken;
      const { valid } = await verifyRecaptchaToken(recaptchaToken, clientIP);
      if (!valid) {
        throw new Error("Security Error");
      }
    }

    paymentRecord = await Payment.create({
      first_name: paymentInputData.firstName,
      last_name: paymentInputData.lastName,
      email_address: paymentInputData.emailAddress,
      address: paymentInputData.address,
      city: paymentInputData.city,
      zip: paymentInputData.zip,
      country: paymentInputData.country,
      amount: parseFloat(paymentInputData.amount),
      currency: paymentInputData.currency,
      status: PAYMENT_STATUS_PENDING,
      ip: clientIP || "",
      frequency: paymentInputData.frequency,
    });

    const gatewayData = await handleGatewayPayment(paymentInputData);

    const formURL = gatewayData["consumer-url"] ?? false;
    const transactionId = gatewayData["transaction-id"] ?? "";

    if (formURL && transactionId) {
      await paymentRecord.update({ transaction_id: transactionId });

      return NextResponse.json(
        {
          success: true,
          formURL,
        },
        { status: 200 }
      );
    } else {
      throw new Error(
        "Form URL or Transaction ID missing from gateway response."
      );
    }
  } catch (error) {
    await logErrorToDB({
      error,
      url: request.url,
      requestData: paymentInputData,
    });

    return NextResponse.json(
      {
        success: false,
        message: error.message,
        error: error,
      },
      { status: 500 }
    );
  }
}
