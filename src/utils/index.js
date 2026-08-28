export const getCardLogo = (cardNumber) => {
  const firstFour = cardNumber.replace(/\s/g, "").slice(0, 4); // Remove spaces
  if (/^34|^37/.test(firstFour)) {
    return "/amex.png";
  } else if (/^35/.test(firstFour)) {
    return "/jcb.png";
  } else if (/^5[1-5]/.test(firstFour)) {
    return "/mastercard.png";
  } else if (/^4/.test(firstFour)) {
    return "/visa.png";
  } else {
    return "/default-card.png";
  }
};

export const formatCardNumber = (value) => {
  const cleanValue = value.replace(/\D/g, "");
  const limitedValue = cleanValue.slice(0, 19); // Allow up to 19 digits

  let formattedValue = "";
  for (let i = 0; i < limitedValue.length; i++) {
    if (i > 0 && i % 4 === 0) {
      formattedValue += " ";
    }
    formattedValue += limitedValue[i];
  }

  return formattedValue;
};

export const formatExpiryDate = (value) => {
  const cleanValue = value.replace(/\D/g, "");
  let limitedValue = cleanValue.slice(0, 4); // Limit to 4 digits (MMYY)

  if (limitedValue.length >= 2) {
    let monthPart = limitedValue.slice(0, 2);
    const monthNum = parseInt(monthPart, 10);

    if (monthNum > 12) {
      monthPart = "12"; // force month to 12 if greater
    } else if (monthNum === 0 && monthPart.length === 2) {
      limitedValue = monthPart + limitedValue.slice(2);
    }

    if (limitedValue.length > 2) {
      limitedValue = limitedValue.slice(0, 2) + "/" + limitedValue.slice(2); // Add slash after MM
    } else {
      limitedValue = limitedValue.slice(0, 2); // Only month part
    }
  }
  return limitedValue;
};

export const validateExpiryDate = (expiryDate) => {
  // Expect MM/YY format
  if (!expiryDate || !/^\d{2}\/\d{2}$/.test(expiryDate)) return false;

  const [monthStr, yearStr] = expiryDate.split("/");
  const monthNum = parseInt(monthStr, 10); // Should be 1-12
  const yearNum = parseInt("20" + yearStr, 10);

  if (isNaN(monthNum) || isNaN(yearNum) || monthNum < 1 || monthNum > 12)
    return false;

  const currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0); // Compare date part only

  const firstDayOfNextMonthAfterExpiry = new Date(yearNum, monthNum, 1);

  if (currentDate >= firstDayOfNextMonthAfterExpiry) {
    return false;
  }

  return true;
};

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Luhn Algorithm check
const isValidLuhn = (cardNumber) => {
  if (/[^0-9-\s]+/.test(cardNumber)) return false;

  let nCheck = 0,
    bEven = false;
  const val = cardNumber.replace(/\D/g, "");

  for (var n = val.length - 1; n >= 0; n--) {
    var cDigit = val.charAt(n),
      nDigit = parseInt(cDigit, 10);

    if (bEven && (nDigit *= 2) > 9) nDigit -= 9;

    nCheck += nDigit;
    bEven = !bEven;
  }

  return nCheck % 10 == 0;
};

export const validateCardNumber = (cardNumber) => {
  const cleanedCardNumber = cardNumber.replace(/\D/g, "");

  if (cleanedCardNumber.length < 13 || cleanedCardNumber.length > 19) {
    return "Card number must be 13 to 19 digits";
  }
  if (!isValidLuhn(cleanedCardNumber)) {
    return "Please enter a valid card number";
  }
  return "";
};

export const validateCVC = (cvc) => {
  const cleanedCVC = cvc.replace(/\D/g, "");
  if (cleanedCVC.length < 3 || cleanedCVC.length > 4) {
    return "CVC must be 3 or 4 digits";
  }
  return "";
};

export const formatSuccessDate = (dateString) => {
  if (!dateString) return "";
  const date = new Date(dateString);

  return date
    .toLocaleString("en-US", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(",", "");
};
