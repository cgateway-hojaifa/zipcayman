// @ts-nocheck
"use client";
import React, { useState, useEffect, useRef } from "react";
import "../../app/MembershipForm.css";
import Image from "next/image";
import "bootstrap/dist/css/bootstrap.min.css";
import {
  formatCardNumber,
  formatExpiryDate,
  getCardLogo,
  isValidEmail,
  validateCardNumber,
  validateCVC,
  validateExpiryDate,
} from "@/utils";
import axios from "axios";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ProtectedPassword from "../../app/protected-password";

const HomeLayout = ({ children }) => {
  const isPasswordProtected = process.env.NEXT_PUBLIC_PROTECTED_PASSWORD;
  const pathname = usePathname();
  const [isPasswordVerified, setIsPasswordVerified] = useState(false);
  const [hasCheckedStorage, setHasCheckedStorage] = useState(false);

  // Only the payment form is gated. /finalize-payment is where the gateway
  // returns the customer, so it must stay reachable without the password.
  const requiresPassword =
    isPasswordProtected === "true" && pathname === "/";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!requiresPassword) {
      setHasCheckedStorage(true);
      return;
    }
    const checkPasswordVerification = () => {
      const verified = sessionStorage.getItem("password_verified");
      if (verified === "true") {
        setIsPasswordVerified(true);
      }
    };
    checkPasswordVerification();
    setHasCheckedStorage(true);

    const handlePasswordVerified = () => {
      checkPasswordVerification();
    };
    window.addEventListener("passwordVerified", handlePasswordVerified);
    return () => {
      window.removeEventListener("passwordVerified", handlePasswordVerified);
    };
  }, [requiresPassword]);

  return (
    <>
      <div
        style={{
          background: "#bac6c6",
          minHeight: "100vh",
          fontFamily: "Roboto",
        }}
      >
        <div style={{ backgroundColor: "white" }} className="header p-1">
          <div className="container mt-4 mb-4">
            <div className="text-center">
              <Link href="/">
                <Image
                  width={186}
                  height={120}
                  className="logo"
                  src="/zip-logo.png"
                  alt="Zip Cayman"
                  priority
                />
              </Link>
            </div>
          </div>
        </div>

        <div className="container-fluid">
          <div className="row justify-content-center">
            {requiresPassword && !hasCheckedStorage ? (
              <div className="col-md-10" aria-hidden="true" />
            ) : requiresPassword && !isPasswordVerified ? (
              <ProtectedPassword />
            ) : (
              children
            )}
          </div>
        </div>

        <div className="footer container-fluid">
          <div className="row justify-content-center" style={{ backgroundColor: "#041e2e" }}>
            <div className="col-md-8 col-lg-6 row text-center text-white">
              <div className="col-md-6 pt-4 pt-md-5 pb-2 text-md-start">
                <p className="mb-2 mb-md-3">
                  © {new Date().getFullYear()} Zip Cayman Ltd. All Rights
                  Reserved.
                </p>
              </div>
              <div className="col-md-6 pb-4 pt-md-5 pb-md-2">
                <p className="text-md-end mb-0">
                  Powered By{" "}
                  <a
                    href="https://www.paysentry.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-white"
                  >
                    PaySentry
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default HomeLayout;
