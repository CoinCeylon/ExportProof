import QRCode from "qrcode";

export function getVerificationUrl(proofCode: string, baseUrl?: string): string {
  const origin = (
    baseUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  return `${origin}/verify/${encodeURIComponent(proofCode.trim().toUpperCase())}`;
}

/**
 * Generates a PNG data URL (`data:image/png;base64,...`) QR code for a proof verification link.
 */
export async function generateProofQrDataUrl(
  proofCode: string,
  baseUrl?: string
): Promise<string> {
  const url = getVerificationUrl(proofCode, baseUrl);
  return QRCode.toDataURL(url, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}

/**
 * Generates an inline SVG QR code string for crisp printing on export invoices/packing lists.
 */
export async function generateProofQrSvg(
  proofCode: string,
  baseUrl?: string
): Promise<string> {
  const url = getVerificationUrl(proofCode, baseUrl);
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
  });
}
