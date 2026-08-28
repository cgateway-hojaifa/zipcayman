// @ts-nocheck
"use client";
import React, { useState, useRef, useEffect } from "react";
import "../MembershipForm.css";
import Image from "next/image";
import "bootstrap/dist/css/bootstrap.min.css";
import {
  isValidEmail,
} from "@/utils";
import axios from "axios";
import { PAYMENT_FREQUENCY_TYPE } from "@/constant";
import { countries } from "@/data/country";
import HCaptcha from "@hcaptcha/react-hcaptcha";

const HCAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY;

const MembershipForm = () => {
  const hcaptchaRef = useRef(null);

  const [errors, setErrors] = useState({
    firstName: "",
    lastName: "",
    emailAddress: "",
    address: "",
    city: "",
    zip: "",
    country: "",
    amount: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");

  const [recaptchaToken, setRecaptchaToken] = useState("");
  const [recaptchaMessage, setRecaptchaMessage] = useState("");

  const country = process.env.NEXT_PUBLIC_HIDDEN_COUNTRY;

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    emailAddress: "",
    address: "",
    city: "",
    zip: "",
    country: country,
    amount: "",
    currency: "KYD",
    frequency: PAYMENT_FREQUENCY_TYPE.ONE_TIME,
  });

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    let newValue = value;

    if (name === "amount") {
      const numericValue = value.replace(/[^0-9.]/g, "");
      newValue = numericValue.replace(/(\..*)\./g, "$1");
    }

    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : newValue,
    }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const getFieldError = (name, value) => {
    let error = "";
    switch (name) {
      case "firstName":
      case "lastName":
      case "address":
      case "city":
      case "zip":
      case "country":
        if (!value?.toString().trim()) {
          error = "This field is required";
        }
        break;
      case "emailAddress":
        if (!value.trim()) {
          error = "This field is required";
        } else if (!isValidEmail(value)) {
          error = "Please enter a valid email address";
        }
        break;
      case "amount":
        if (value === "" || isNaN(value)) {
          error = "This field is required and must be a valid number";
        } else if (Number(value) <= 0) {
          error = "Amount must be greater than zero";
        }
        break;
      default:
        break;
    }
    return error;
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    const error = getFieldError(name, formData[name]);
    if (error) {
      setErrors((prev) => ({ ...prev, [name]: error }));
    } else {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  useEffect(() => {
    if (recaptchaToken) {
      setRecaptchaMessage("");
    }
  }, [recaptchaToken]);

  const handleHCaptchaVerify = (token) => {
    setRecaptchaToken(token || "");
  };

  const handleHCaptchaExpire = () => {
    setRecaptchaToken("");
    setRecaptchaMessage("Security verification expired. Please check again.");
  };

  const validateForm = () => {
    const newErrors = {};
    let formIsValid = true;

    const fieldsToValidate = [
      "firstName",
      "lastName",
      "emailAddress",
      "address",
      "city",
      "zip",
      "country",
      "amount",
    ];

    fieldsToValidate.forEach((field) => {
      const error = getFieldError(field, formData[field]);
      if (error) {
        newErrors[field] = error;
        formIsValid = false;
      }
    });

    setErrors(newErrors);
    return formIsValid;
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      console.log("Validation errors on submit:", errors);
      return;
    }

    if (HCAPTCHA_SITE_KEY && !recaptchaToken) {
      setRecaptchaMessage(
        "Please complete the security verification before submitting."
      );
      return;
    }

    setIsLoading(true);
    setPaymentError("");

    try {
      const apiPayload = {
        ...formData,
      };
      apiPayload.recaptchaToken = recaptchaToken;

      const { data } = await axios.post(
        "/api/payments/create-form-url",
        apiPayload
      );

      if (!data.formURL) {
        setPaymentError("Payment failed. Please try again.");
        setIsLoading(false);
        return;
      }

      window.location.href = data.formURL;
    } catch (error) {
      console.error("Payment error:", error);
      setPaymentError(
        error.response?.data?.message == "Security Error"
          ? "Payment failed due to security issues."
          : "Payment failed. Please try again."
      );
      hcaptchaRef.current?.resetCaptcha();
      setRecaptchaToken("");
      setIsLoading(false);
    }
  };

  return (
    <div className=""  style={{
          padding: "0 20px",
          maxWidth: "940px",
          width: "100%",
        }}>
      <form className="form-area" onSubmit={handlePayment} noValidate>
        <h2 className="text-center form-title">
          Please provide the following information
        </h2>
        <div className="row">
          <div className="mb-4 col-sm-6">
            <label htmlFor="firstName" className="form-label">
              First Name
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              name="firstName"
              className={`form-control ${errors.firstName ? "is-invalid" : ""}`}
              id="firstName"
              required
              value={formData.firstName}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Please enter your first name"
            />
            {errors.firstName && (
              <div className="invalid-feedback">{errors.firstName}</div>
            )}
          </div>
          <div className="mb-4 col-sm-6">
            <label htmlFor="lastName" className="form-label">
              Last Name
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              name="lastName"
              className={`form-control ${errors.lastName ? "is-invalid" : ""}`}
              id="lastName"
              required
              value={formData.lastName}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Please enter your last name"
            />
            {errors.lastName && (
              <div className="invalid-feedback">{errors.lastName}</div>
            )}
          </div>
        </div>
        <div className="row">
          <div className="mb-4 col-sm-6">
            <label htmlFor="emailAddress" className="form-label">
              Email Address
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="email"
              name="emailAddress"
              className={`form-control ${
                errors.emailAddress ? "is-invalid" : ""
              }`}
              id="emailAddress"
              required
              value={formData.emailAddress}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Please enter email address correctly"
            />
            {errors.emailAddress && (
              <div className="invalid-feedback">{errors.emailAddress}</div>
            )}
          </div>
          <div className="mb-4 col-sm-6">
            <label htmlFor="address" className="form-label">
              Address
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              name="address"
              className={`form-control ${errors.address ? "is-invalid" : ""}`}
              id="address"
              required
              value={formData.address}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Enter your address"
            />
            {errors.address && (
              <div className="invalid-feedback">{errors.address}</div>
            )}
          </div>
        </div>
        <div className="row">
          <div className="mb-4 col-sm-6">
            <label htmlFor="city" className="form-label">
              City
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              name="city"
              className={`form-control ${errors.city ? "is-invalid" : ""}`}
              id="city"
              required
              value={formData.city}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Enter your city"
            />
            {errors.city && (
              <div className="invalid-feedback">{errors.city}</div>
            )}
          </div>
          <div className="mb-4 col-sm-6">
            <label htmlFor="zip" className="form-label">
              Zip / Postal Code
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              type="text"
              name="zip"
              className={`form-control ${errors.zip ? "is-invalid" : ""}`}
              id="zip"
              required
              value={formData.zip}
              onChange={handleInputChange}
              onBlur={handleBlur}
              placeholder="Enter your zip code"
            />
            {errors.zip && <div className="invalid-feedback">{errors.zip}</div>}
          </div>
        </div>
        <div className="row">
          <div className="mb-4 col-sm-6">
            <label htmlFor="country" className="form-label">
              Country
              <span className="required-mark" aria-hidden="true">*</span>
            </label>
            <select
              name="country"
              id="country"
              required
              className={`form-select ${errors.country ? "is-invalid" : ""}`}
              value={formData.country}
              onChange={handleInputChange}
              onBlur={handleBlur}
            >
              {countries.map((country) => (
                <option key={country.value} value={country.value}>
                  {country.label}
                </option>
              ))}
            </select>
            {errors.country && (
              <div className="invalid-feedback">{errors.country}</div>
            )}
          </div>
          <div className="mb-4 col-sm-6">
            <label htmlFor="currency" className="form-label">
              Select Currency
            </label>
            <select
              name="currency"
              id="currency"
              className="form-select"
              value={formData.currency}
              onChange={handleInputChange}
            >
              <option value="KYD">KYD</option>
              <option value="USD">USD</option>
            </select>
          </div>
        </div>
        <div className="donation-section mb-4">
          <div className="row align-items-start g-3">
            <div className="col-12 col-sm-6">
              <label htmlFor="amount" className="form-label">
                {formData.currency === "KYD"
                  ? "Amount (KYD$)"
                  : "Amount (USD$)"}
                <span className="required-mark" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="input-group">
                <input
                  type="text"
                  name="amount"
                  id="amount"
                  required
                  className={`form-control ${
                    errors.amount ? "is-invalid" : ""
                  }`}
                  value={formData.amount}
                  onChange={handleInputChange}
                  onBlur={handleBlur}
                  min="1"
                  inputMode="decimal"
                  placeholder="Enter amount"
                />
                {errors.amount && (
                  <div className="invalid-feedback">{errors.amount}</div>
                )}
              </div>
            </div>
            <div className="col-12 col-sm-6">
              <label htmlFor="frequency" className="form-label">
                Frequency
              </label>
              <select
                name="frequency"
                id="frequency"
                className="form-select"
                value={formData.frequency}
                onChange={handleInputChange}
              >
                <option value={PAYMENT_FREQUENCY_TYPE.MONTHLY}>Monthly</option>
                <option value={PAYMENT_FREQUENCY_TYPE.ONE_TIME}>
                  One Time
                </option>
              </select>
            </div>
          </div>
        </div>

        <div className="">
          {HCAPTCHA_SITE_KEY && (
            <div className=" mt-2">
              <div className="recaptcha-field">
                <HCaptcha
                  sitekey={HCAPTCHA_SITE_KEY}
                  onVerify={handleHCaptchaVerify}
                  onExpire={handleHCaptchaExpire}
                  ref={hcaptchaRef}
                />
                {recaptchaMessage && (
                  <div className="text-danger text-center mt-2">
                    {recaptchaMessage}
                  </div>
                )}
              </div>
            </div>
          )}
          {paymentError && (
            <div className="text-danger mt-2 fs-5 text-center">
              {paymentError}
            </div>
          )}
          <div className="col-12 mt-3">
            <button
              className="complete-order"
              type="submit"
              disabled={isLoading}
            >
              {!isLoading ? (
                <div className="normal">
                  <div className="normal">
                    <span>{`Pay ${formData.currency} $ ${
                      formData.amount || 0
                    }`}</span>
                  </div>
                </div>
              ) : (
                <div className="loading d-flex justify-content-center align-items-center">
                  <div className="spinner-border text-light" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                </div>
              )}
            </button>
          </div>

          <div className="col-12 mt-3 mb-3 text-center">
            <small className="text-muted">
              🔒 Your payment is protected and encrypted
            </small>
            <div className="mb-3 text-center logos row justify-content-center align-items-center">
              <div className="mt-3 col-auto">
                <Image
                  className="protected-image"
                  alt="PCI DDS"
                  src="/pci.png"
                  width={100}
                  height={50}
                />
              </div>
              <div className="mt-3 col-auto">
                <Image
                  className="protected-image"
                  alt="PCI DDS"
                  src="/3d.png"
                  width={100}
                  height={50}
                />
              </div>
              <div className="mt-3 col-auto">
                <Image
                  className="protected-image"
                  alt="PCI DDS"
                  src="/ssl.png"
                  width={100}
                  height={50}
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

export default MembershipForm;
