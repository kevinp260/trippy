/** What each country pays with, for a trip's first guess. Countries left out keep the euro. */
const BY_CURRENCY: Record<string, string> = {
  EUR: "AD AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MC ME MT NL PT SI SK SM VA XK",
  AED: "AE", ALL: "AL", AMD: "AM", ARS: "AR", AUD: "AU KI NR TV", AZN: "AZ", BAM: "BA", BDT: "BD", BHD: "BH", BOB: "BO", BRL: "BR", BWP: "BW", CAD: "CA",
  CHF: "CH LI", CLP: "CL", CNY: "CN", COP: "CO", CRC: "CR", CUP: "CU", CZK: "CZ", DKK: "DK FO GL", DOP: "DO", DZD: "DZ", EGP: "EG", ETB: "ET", FJD: "FJ",
  GBP: "GB GG IM JE", GEL: "GE", GTQ: "GT", HKD: "HK", HNL: "HN", HUF: "HU", IDR: "ID", ILS: "IL", INR: "IN", IQD: "IQ", IRR: "IR", ISK: "IS", JMD: "JM",
  JOD: "JO", JPY: "JP", KES: "KE", KGS: "KG", KHR: "KH", KRW: "KR", KWD: "KW", KZT: "KZ", LAK: "LA", LBP: "LB", LKR: "LK", MAD: "MA", MDL: "MD", MGA: "MG",
  MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MUR: "MU", MVR: "MV", MXN: "MX", MYR: "MY", NAD: "NA", NGN: "NG", NIO: "NI", NOK: "NO", NPR: "NP", NZD: "NZ",
  OMR: "OM", PEN: "PE", PHP: "PH", PKR: "PK", PLN: "PL", PYG: "PY", QAR: "QA", RON: "RO", RSD: "RS", RUB: "RU", RWF: "RW", SAR: "SA", SCR: "SC", SEK: "SE",
  SGD: "SG", THB: "TH", TND: "TN", TRY: "TR", TWD: "TW", TZS: "TZ", UAH: "UA", UGX: "UG", USD: "US EC SV PA PR", UYU: "UY", UZS: "UZ", VND: "VN",
  XAF: "CM CF CG GA GQ TD", XOF: "BF BJ CI GW ML NE SN TG", XPF: "NC PF WF", ZAR: "ZA", ZMW: "ZM",
};

const currencies = new Map(Object.entries(BY_CURRENCY).flatMap(([currency, countries]) => countries.split(" ").map((country) => [country, currency] as const)));

export function currencyForCountry(countryCode: string) {
  return currencies.get(countryCode.toUpperCase()) ?? null;
}
