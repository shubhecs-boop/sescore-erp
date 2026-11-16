// GSTIN utilities: state-code map, format validation, place-of-supply derivation.
// GSTIN format: 2-digit state code + 10-char PAN + 1-digit entity + 1 char (Z) + 1 checksum
// Reference: GSTN public state code list.

export const GST_STATE_CODES: Record<string, { code: string; name: string }> = {
  "01": { code: "JK", name: "Jammu & Kashmir" },
  "02": { code: "HP", name: "Himachal Pradesh" },
  "03": { code: "PB", name: "Punjab" },
  "04": { code: "CH", name: "Chandigarh" },
  "05": { code: "UK", name: "Uttarakhand" },
  "06": { code: "HR", name: "Haryana" },
  "07": { code: "DL", name: "Delhi" },
  "08": { code: "RJ", name: "Rajasthan" },
  "09": { code: "UP", name: "Uttar Pradesh" },
  "10": { code: "BR", name: "Bihar" },
  "11": { code: "SK", name: "Sikkim" },
  "12": { code: "AR", name: "Arunachal Pradesh" },
  "13": { code: "NL", name: "Nagaland" },
  "14": { code: "MN", name: "Manipur" },
  "15": { code: "MZ", name: "Mizoram" },
  "16": { code: "TR", name: "Tripura" },
  "17": { code: "ML", name: "Meghalaya" },
  "18": { code: "AS", name: "Assam" },
  "19": { code: "WB", name: "West Bengal" },
  "20": { code: "JH", name: "Jharkhand" },
  "21": { code: "OD", name: "Odisha" },
  "22": { code: "CG", name: "Chhattisgarh" },
  "23": { code: "MP", name: "Madhya Pradesh" },
  "24": { code: "GJ", name: "Gujarat" },
  "26": { code: "DNHDD", name: "Dadra & Nagar Haveli and Daman & Diu" },
  "27": { code: "MH", name: "Maharashtra" },
  "29": { code: "KA", name: "Karnataka" },
  "30": { code: "GA", name: "Goa" },
  "31": { code: "LD", name: "Lakshadweep" },
  "32": { code: "KL", name: "Kerala" },
  "33": { code: "TN", name: "Tamil Nadu" },
  "34": { code: "PY", name: "Puducherry" },
  "35": { code: "AN", name: "Andaman & Nicobar" },
  "36": { code: "TG", name: "Telangana" },
  "37": { code: "AP", name: "Andhra Pradesh" },
  "38": { code: "LA", name: "Ladakh" },
  "97": { code: "OT", name: "Other Territory" },
  "99": { code: "OC", name: "Other Country" },
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function isValidGstin(g: string | null | undefined): boolean {
  if (!g) return false;
  return GSTIN_REGEX.test(g.trim().toUpperCase());
}

export function stateFromGstin(g: string | null | undefined): { code: string; name: string; numeric: string } | null {
  if (!g || g.length < 2) return null;
  const num = g.trim().substring(0, 2);
  const entry = GST_STATE_CODES[num];
  return entry ? { ...entry, numeric: num } : null;
}

/** Derive intra/inter from supplier vs recipient GSTIN (preferred) with fallback to state codes. */
export function gstSupplyMode(
  supplier: { gstin?: string | null; state_code?: string | null },
  recipient: { gstin?: string | null; state_code?: string | null }
): "intra" | "inter" {
  const sFromGstin = stateFromGstin(supplier.gstin)?.numeric ?? null;
  const rFromGstin = stateFromGstin(recipient.gstin)?.numeric ?? null;
  const s = sFromGstin ?? (supplier.state_code ?? "").toUpperCase();
  const r = rFromGstin ?? (recipient.state_code ?? "").toUpperCase();
  if (!s || !r) return "intra";
  return s === r ? "intra" : "inter";
}
