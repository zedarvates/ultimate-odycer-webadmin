/**
 * Ultimate Odycer - Fiscal & Tax Management Module
 * Implements EU VAT rules and locality-based tax calculations.
 */

export interface TaxRate {
  countryCode: string;
  countryName: string;
  standardRate: number;
}

/**
 * standard VAT rates for EU member states (as of 2024)
 */
export const EU_VAT_RATES: Record<string, TaxRate> = {
  AT: { countryCode: 'AT', countryName: 'Austria', standardRate: 20 },
  BE: { countryCode: 'BE', countryName: 'Belgium', standardRate: 21 },
  BG: { countryCode: 'BG', countryName: 'Bulgaria', standardRate: 20 },
  CY: { countryCode: 'CY', countryName: 'Cyprus', standardRate: 19 },
  CZ: { countryCode: 'CZ', countryName: 'Czech Republic', standardRate: 21 },
  DE: { countryCode: 'DE', countryName: 'Germany', standardRate: 19 },
  DK: { countryCode: 'DK', countryName: 'Denmark', standardRate: 25 },
  EE: { countryCode: 'EE', countryName: 'Estonia', standardRate: 22 },
  EL: { countryCode: 'EL', countryName: 'Greece', standardRate: 24 },
  ES: { countryCode: 'ES', countryName: 'Spain', standardRate: 21 },
  FI: { countryCode: 'FI', countryName: 'Finland', standardRate: 24 },
  FR: { countryCode: 'FR', countryName: 'France', standardRate: 20 },
  HR: { countryCode: 'HR', countryName: 'Croatia', standardRate: 25 },
  HU: { countryCode: 'HU', countryName: 'Hungary', standardRate: 27 },
  IE: { countryCode: 'IE', countryName: 'Ireland', standardRate: 23 },
  IT: { countryCode: 'IT', countryName: 'Italy', standardRate: 22 },
  LT: { countryCode: 'LT', countryName: 'Lithuania', standardRate: 21 },
  LU: { countryCode: 'LU', countryName: 'Luxembourg', standardRate: 17 },
  LV: { countryCode: 'LV', countryName: 'Latvia', standardRate: 21 },
  MT: { countryCode: 'MT', countryName: 'Malta', standardRate: 18 },
  NL: { countryCode: 'NL', countryName: 'Netherlands', standardRate: 21 },
  PL: { countryCode: 'PL', countryName: 'Poland', standardRate: 23 },
  PT: { countryCode: 'PT', countryName: 'Portugal', standardRate: 23 },
  RO: { countryCode: 'RO', countryName: 'Romania', standardRate: 19 },
  SE: { countryCode: 'SE', countryName: 'Sweden', standardRate: 25 },
  SI: { countryCode: 'SI', countryName: 'Slovenia', standardRate: 22 },
  SK: { countryCode: 'SK', countryName: 'Slovakia', standardRate: 20 },
};

export interface TaxCalculation {
  netAmount: number;
  taxAmount: number;
  grossAmount: number;
  taxRate: number;
  countryCode: string;
}

/**
 * Calculates tax for a given net amount and country.
 * Handles B2B reverse charge if applicable.
 */
export const calculateTax = (
  netAmount: number,
  countryCode: string,
  isB2B: boolean = false,
  hasValidVatNumber: boolean = false
): TaxCalculation => {
  const country = EU_VAT_RATES[countryCode.toUpperCase()];
  
  // Rule: B2B intra-EU with valid VAT number = 0% (Reverse Charge)
  // Except if same country (e.g. FR to FR)
  const effectiveRate = (isB2B && hasValidVatNumber && countryCode.toUpperCase() !== 'FR') 
    ? 0 
    : (country?.standardRate || 0);

  const taxAmount = netAmount * (effectiveRate / 100);
  
  return {
    netAmount,
    taxAmount,
    grossAmount: netAmount + taxAmount,
    taxRate: effectiveRate,
    countryCode: countryCode.toUpperCase()
  };
};

/**
 * Validates a VAT number format (Simple check)
 */
export const validateVatNumberFormat = (vatNumber: string): boolean => {
  const regex = /^[A-Z]{2}[0-9A-Z]{2,12}$/;
  return regex.test(vatNumber.replace(/\s/g, '').toUpperCase());
};

/**
 * Generates an invoice number following the project's sequential rule: 
 * INV-YYYY-MM-[SEQ]
 */
export const generateInvoiceNumber = (sequence: number): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const seq = String(sequence).padStart(5, '0');
  return `INV-${year}-${month}-${seq}`;
};
