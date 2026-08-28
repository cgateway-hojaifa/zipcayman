export function getIpAddress(request) {
  const xForwardedFor = request.headers.get("x-forwarded-for");
  const realIP = request.headers.get("x-real-ip");
  const remoteIP = request.ip || null;

  let ipList = [];

  if (xForwardedFor) {
    ipList = xForwardedFor.split(",").map((ip) => ip.trim());
  }

  if (realIP) {
    ipList.push(realIP.trim());
  }

  if (remoteIP) {
    ipList.push(remoteIP.trim());
  }

  // Prefer IPv4 if available, otherwise fallback to first
  let selectedIP =
    ipList.find((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) ||
    ipList[0] ||
    "unknown";

  // Strip wrapping quotes if present
  selectedIP = selectedIP.replace(/^"+|"+$/g, "").trim();

  // Remove port from bracketed IPv6 ("[IPv6]:port")
  if (selectedIP.startsWith("[") && selectedIP.includes("]:")) {
    selectedIP = selectedIP.slice(1, selectedIP.indexOf("]"));
  }

  // Remove port from unbracketed IPv6 with trailing :port
  else if (
    selectedIP.includes(":") &&
    selectedIP.split(":").length > 2 &&
    selectedIP.match(/:[0-9]+$/)
  ) {
    selectedIP = selectedIP.replace(/:[0-9]+$/, "");
  }

  // Remove port from IPv4 ("192.168.0.1:3000")
  else if (
    selectedIP.includes(":") &&
    selectedIP.split(":").length === 2 &&
    /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(selectedIP)
  ) {
    selectedIP = selectedIP.split(":")[0];
  }

  return selectedIP;
}
