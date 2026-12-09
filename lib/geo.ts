// Simplified Czechia for the 2D sites map: border outline + city coordinates (lon, lat).

export const CZ_OUTLINE: [number, number][] = [
  [12.09, 50.25], [12.55, 50.4], [13.05, 50.5], [13.55, 50.7], [14.05, 50.8], [14.4, 50.93], [14.65, 50.85], [14.82, 51.05],
  [15.1, 51.0], [15.25, 50.88], [15.75, 50.75], [16.1, 50.65], [16.35, 50.66], [16.45, 50.5], [16.25, 50.4], [16.55, 50.2],
  [16.85, 50.45], [17.1, 50.4], [17.25, 50.33], [17.7, 50.3], [17.75, 50.18], [18.05, 50.05], [18.35, 49.95], [18.6, 49.85],
  [18.85, 49.52], [18.5, 49.45], [18.2, 49.28], [17.9, 48.95], [17.5, 48.8], [17.1, 48.85], [16.95, 48.62], [16.55, 48.8],
  [16.1, 48.75], [15.7, 48.85], [15.25, 48.98], [14.95, 48.98], [14.7, 48.6], [14.3, 48.55], [13.85, 48.77], [13.45, 48.95],
  [13.1, 49.2], [12.75, 49.4], [12.55, 49.65], [12.45, 49.85], [12.2, 50.1],
];

export const CITY_LL: Record<string, [number, number]> = {
  PRAHA: [14.42, 50.08], BRNO: [16.61, 49.2], OSTRAVA: [18.29, 49.83], PLZEN: [13.38, 49.75], LIBEREC: [15.06, 50.77],
  OLOMOUC: [17.25, 49.59], "CESKE-BUDEJOVICE": [14.47, 48.97], "HRADEC-KRALOVE": [15.83, 50.21], "USTI-NAD-LABEM": [14.03, 50.66],
  PARDUBICE: [15.78, 50.04], ZLIN: [17.67, 49.23], HAVIROV: [18.44, 49.78], KLADNO: [14.1, 50.15], MOST: [13.64, 50.5],
  OPAVA: [17.9, 49.94], "FRYDEK-MISTEK": [18.35, 49.68], KARVINA: [18.54, 49.86], JIHLAVA: [15.59, 49.4], TEPLICE: [13.82, 50.64],
  DECIN: [14.21, 50.77], "KARLOVY-VARY": [12.87, 50.23], CHOMUTOV: [13.42, 50.46], JABLONEC: [15.17, 50.72],
  "MLADA-BOLESLAV": [14.9, 50.41], PROSTEJOV: [17.11, 49.47], PREROV: [17.45, 49.46], "CESKA-LIPA": [14.54, 50.69],
  TREBIC: [15.88, 49.22], TABOR: [14.66, 49.41], ZNOJMO: [16.05, 48.86], KOLIN: [15.2, 50.03], PRIBRAM: [14.01, 49.69],
  CHEB: [12.37, 50.08], PISEK: [14.15, 49.31], TRUTNOV: [15.91, 50.56], KROMERIZ: [17.39, 49.3], VSETIN: [17.99, 49.34],
  SUMPERK: [16.97, 49.97], "UHERSKE-HRADISTE": [17.46, 49.07], BRECLAV: [16.88, 48.76], HODONIN: [17.13, 48.85],
  LITOMERICE: [14.13, 50.53], NACHOD: [16.16, 50.42], BENESOV: [14.69, 49.78], BEROUN: [14.07, 49.96], MELNIK: [14.47, 50.35],
  "KUTNA-HORA": [15.27, 49.95], RAKOVNIK: [13.73, 50.1], STRAKONICE: [13.9, 49.26], KLATOVY: [13.3, 49.4], DOMAZLICE: [12.93, 49.44],
  "JINDRICHUV-HRADEC": [15.0, 49.14], "HAVLICKUV-BROD": [15.58, 49.61], "ZDAR-NAD-SAZAVOU": [15.94, 49.56], SVITAVY: [16.47, 49.76],
  ORLOVA: [18.43, 49.85], BOHUMIN: [18.36, 49.9], TRINEC: [18.67, 49.68], "NOVY-JICIN": [18.01, 49.59],
  "VALASSKE-MEZIRICI": [17.97, 49.47], BLANSKO: [16.64, 49.36], VYSKOV: [17.0, 49.28], KOPRIVNICE: [18.14, 49.6],
  JIRNY: [14.7, 50.12], MODRICE: [16.61, 49.13],
};

/** Map units: 1 unit ≈ 1 km-ish, flat projection good enough at this latitude. */
const K = 140;
const COS = Math.cos((49.8 * Math.PI) / 180);
export const project = ([lon, lat]: [number, number]): [number, number] => [(lon - 12.0) * COS * K, (51.15 - lat) * K];
export const MAP_W = (18.95 - 12.0) * COS * K;
export const MAP_H = (51.15 - 48.45) * K;

export const pretty = (city: string) =>
  city
    .toLowerCase()
    .split("-")
    .map((w) => (["nad", "pod"].includes(w) ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
