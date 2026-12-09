// Hardware/software catalog. Vendor/family/platform strings follow IP Fabric's own values.

export type Platform = {
  key: string;
  vendor: string;
  family: string;
  platform: string;
  model: string;
  devType: string;
  versions: string[];
  image: string;
  processor: string;
  memGb: number;
  ports: number;
  uplinks: number; // last N ports are uplinks
  ifName: (i: number, uplink: boolean) => string;
  ifLong: (i: number, uplink: boolean) => string;
  speed: (uplink: boolean) => string;
  eol?: { announced: string; endOfSupport: string };
  icon?: string;
};

const cat = (n: number) => ({
  ifName: (i: number, up: boolean) => (up ? `Te1/1/${i - n + 1}` : `Gi1/0/${i + 1}`),
  ifLong: (i: number, up: boolean) => (up ? `TenGigabitEthernet1/1/${i - n + 1}` : `GigabitEthernet1/0/${i + 1}`),
});
const nx = {
  ifName: (i: number) => `Eth1/${i + 1}`,
  ifLong: (i: number) => `Ethernet1/${i + 1}`,
};
const rtr = {
  ifName: (i: number) => `Gi0/0/${i}`,
  ifLong: (i: number) => `GigabitEthernet0/0/${i}`,
};

export const PLATFORMS: Record<string, Platform> = {
  // --- campus / store switching
  c9200: { key: "c9200", vendor: "cisco", family: "ios-xe", platform: "cat9k", model: "C9200-48P", devType: "switch", versions: ["17.9.4a", "17.9.5", "17.12.3"], image: "cat9k_lite_iosxe.17.09.04a.SPA.bin", processor: "ARM64", memGb: 2, ports: 52, uplinks: 4, ...cat(48), speed: (u) => (u ? "10Gbps" : "1Gbps") },
  c9300: { key: "c9300", vendor: "cisco", family: "ios-xe", platform: "cat9k", model: "C9300-48P", devType: "l3switch", versions: ["17.9.4a", "17.12.3"], image: "cat9k_iosxe.17.09.04a.SPA.bin", processor: "X86", memGb: 8, ports: 56, uplinks: 8, ...cat(48), speed: (u) => (u ? "10Gbps" : "1Gbps") },
  c9500: { key: "c9500", vendor: "cisco", family: "ios-xe", platform: "cat9k", model: "C9500-48Y4C", devType: "l3switch", versions: ["17.9.4a"], image: "cat9k_iosxe.17.09.04a.SPA.bin", processor: "X86", memGb: 16, ports: 52, uplinks: 4, ifName: (i) => `Twe1/0/${i + 1}`, ifLong: (i) => `TwentyFiveGigE1/0/${i + 1}`, speed: () => "25Gbps" },
  c2960x: { key: "c2960x", vendor: "cisco", family: "ios", platform: "c2960x", model: "WS-C2960X-48FPD-L", devType: "switch", versions: ["15.2(7)E8", "15.2(4)E10"], image: "c2960x-universalk9-mz.152-7.E8.bin", processor: "APM86XXX", memGb: 0.5, ports: 50, uplinks: 2, ...cat(48), speed: (u) => (u ? "10Gbps" : "1Gbps"), eol: { announced: "2022-10-31", endOfSupport: "2027-10-31" } },
  c3750x: { key: "c3750x", vendor: "cisco", family: "ios", platform: "c3750x", model: "WS-C3750X-48P-S", devType: "l3switch", versions: ["15.2(4)E10"], image: "c3750e-universalk9-mz.152-4.E10.bin", processor: "PowerPC405", memGb: 0.25, ports: 52, uplinks: 4, ...cat(48), speed: (u) => (u ? "10Gbps" : "1Gbps"), eol: { announced: "2016-10-30", endOfSupport: "2021-10-31" } },
  aruba6300: { key: "aruba6300", vendor: "aruba", family: "arubacx", platform: "6300", model: "JL659A 6300M 48SR5", devType: "switch", versions: ["FL.10.13.1010", "FL.10.11.1021"], image: "FL_10_13_1010", processor: "ARM", memGb: 4, ports: 52, uplinks: 4, ifName: (i) => `1/1/${i + 1}`, ifLong: (i) => `1/1/${i + 1}`, speed: (u) => (u ? "25Gbps" : "1Gbps") },
  aruba8325: { key: "aruba8325", vendor: "aruba", family: "arubacx", platform: "8325", model: "JL625A 8325-48Y8C", devType: "l3switch", versions: ["GL.10.13.1010"], image: "GL_10_13_1010", processor: "X86", memGb: 16, ports: 56, uplinks: 8, ifName: (i) => `1/1/${i + 1}`, ifLong: (i) => `1/1/${i + 1}`, speed: () => "25Gbps" },
  // --- data center
  n9k93180: { key: "n9k93180", vendor: "cisco", family: "nx-os", platform: "nx9000", model: "N9K-C93180YC-FX", devType: "l3switch", versions: ["10.3(4a)", "9.3(12)"], image: "bootflash:///nxos64-cs.10.3.4a.M.bin", processor: "Intel(R) Xeon(R) CPU D-1526 @ 1.80GHz", memGb: 24, ports: 54, uplinks: 6, ...nx, speed: (u) => (u ? "100Gbps" : "25Gbps") },
  n9k9504: { key: "n9k9504", vendor: "cisco", family: "nx-os", platform: "nx9000", model: "N9K-C9504", devType: "l3switch", versions: ["10.3(4a)"], image: "bootflash:///nxos64-cs.10.3.4a.M.bin", processor: "Intel(R) Xeon(R) CPU E5-2403 v2 @ 1.80GHz", memGb: 32, ports: 72, uplinks: 8, ...nx, speed: () => "100Gbps" },
  aciLeaf: { key: "aciLeaf", vendor: "cisco", family: "aci", platform: "nx9000-aci", model: "N9K-C93240YC-FX2", devType: "aciLeaf", icon: "aciLeaf", versions: ["16.0(5h)"], image: "/bootflash/auto-s", processor: "Intel(R) Xeon(R) D-1526 @ 1.80GHz", memGb: 24, ports: 60, uplinks: 12, ifName: (i) => `eth1/${i + 1}`, ifLong: (i) => `eth1/${i + 1}`, speed: (u) => (u ? "100Gbps" : "25Gbps") },
  aciSpine: { key: "aciSpine", vendor: "cisco", family: "aci", platform: "nx9000-aci", model: "N9K-C9364C", devType: "aciSpine", icon: "aciSpine", versions: ["16.0(5h)"], image: "/bootflash/auto-s", processor: "Intel(R) Xeon(R) CPU D-1528 @ 1.90GHz", memGb: 32, ports: 64, uplinks: 0, ifName: (i) => `eth1/${i + 1}`, ifLong: (i) => `eth1/${i + 1}`, speed: () => "100Gbps" },
  asr1k: { key: "asr1k", vendor: "cisco", family: "ios-xe", platform: "asr1000", model: "ASR1001-HX", devType: "router", versions: ["17.9.4a"], image: "asr1001x-universalk9.17.09.04a.SPA.bin", processor: "Intel(R) Xeon(R) CPU D-1530", memGb: 16, ports: 12, uplinks: 4, ...rtr, speed: () => "10Gbps" },
  c8500: { key: "c8500", vendor: "cisco", family: "ios-xe", platform: "c8500", model: "C8500-12X", devType: "router", versions: ["17.12.3"], image: "c8000aep-universalk9.17.12.03.SPA.bin", processor: "Intel(R) Xeon(R) D-2187NT", memGb: 32, ports: 12, uplinks: 4, ifName: (i) => `Te0/0/${i}`, ifLong: (i) => `TenGigabitEthernet0/0/${i}`, speed: () => "10Gbps" },
  pa5450: { key: "pa5450", vendor: "paloalto", family: "pan-os", platform: "pa-5400", model: "PA-5450", devType: "fw", versions: ["11.1.4-h7", "10.2.10-h3"], image: "PanOS_5400-11.1.4-h7", processor: "Intel", memGb: 128, ports: 24, uplinks: 4, ifName: (i) => `ethernet1/${i + 1}`, ifLong: (i) => `ethernet1/${i + 1}`, speed: () => "10Gbps" },
  bigip: { key: "bigip", vendor: "f5", family: "big-ip", platform: "big-ip", model: "BIG-IP i10800", devType: "lb", versions: ["17.1.1.3"], image: "BIGIP-17.1.1.3-0.0.5", processor: "Intel(R) Xeon(R) CPU E5-2658", memGb: 128, ports: 12, uplinks: 4, ifName: (i) => `1.${i + 1}`, ifLong: (i) => `1.${i + 1}`, speed: () => "10Gbps" },
  c9800: { key: "c9800", vendor: "cisco", family: "ios-xe", platform: "c9800", model: "C9800-40-K9", devType: "wlc", versions: ["17.9.4a"], image: "C9800-40-universalk9_wlc.17.09.04a.SPA.bin", processor: "Intel", memGb: 32, ports: 4, uplinks: 4, ifName: (i) => `Te0/0/${i}`, ifLong: (i) => `TenGigabitEthernet0/0/${i}`, speed: () => "10Gbps" },
  vsmart: { key: "vsmart", vendor: "cisco", family: "viptela", platform: "vsmart", model: "vsmart", devType: "securityManagement", versions: ["20.12.4"], image: "viptela-20.12.4", processor: "Intel", memGb: 16, ports: 2, uplinks: 1, ifName: (i) => `eth${i}`, ifLong: (i) => `eth${i}`, speed: () => "10Gbps" },
  // --- WAN edge
  c8200: { key: "c8200", vendor: "cisco", family: "ios-xe", platform: "c8200", model: "C8200-1N-4T", devType: "router", versions: ["17.12.3", "17.9.4a"], image: "c8000be-universalk9.17.12.03.SPA.bin", processor: "Intel", memGb: 8, ports: 6, uplinks: 2, ...rtr, speed: () => "1Gbps" },
  c8300: { key: "c8300", vendor: "cisco", family: "ios-xe", platform: "c8300", model: "C8300-1N1S-6T", devType: "router", versions: ["17.12.3"], image: "c8000be-universalk9.17.12.03.SPA.bin", processor: "Intel", memGb: 8, ports: 8, uplinks: 2, ...rtr, speed: () => "1Gbps" },
  isr4331: { key: "isr4331", vendor: "cisco", family: "ios-xe", platform: "isr4300", model: "ISR4331/K9", devType: "router", versions: ["16.12.4", "16.9.8"], image: "isr4300-universalk9.16.12.04.SPA.bin", processor: "Intel", memGb: 4, ports: 4, uplinks: 1, ...rtr, speed: () => "1Gbps", eol: { announced: "2022-11-07", endOfSupport: "2028-11-30" } },
  isr4451: { key: "isr4451", vendor: "cisco", family: "ios-xe", platform: "isr4400", model: "ISR4451-X/K9", devType: "router", versions: ["17.9.4a"], image: "isr4400-universalk9.17.09.04a.SPA.bin", processor: "Intel", memGb: 8, ports: 4, uplinks: 1, ...rtr, speed: () => "1Gbps", eol: { announced: "2022-11-07", endOfSupport: "2028-11-30" } },
  fg200f: { key: "fg200f", vendor: "fortinet", family: "fortigate", platform: "fortigate", model: "FortiGate-200F", devType: "fw", versions: ["v7.2.8,build1639", "v7.4.4,build2662"], image: "FGT_200F-v7.2.8", processor: "ARM", memGb: 8, ports: 18, uplinks: 2, ifName: (i) => `port${i + 1}`, ifLong: (i) => `port${i + 1}`, speed: () => "1Gbps" },
  fg600f: { key: "fg600f", vendor: "fortinet", family: "fortigate", platform: "fortigate", model: "FortiGate-600F", devType: "fw", versions: ["v7.4.4,build2662"], image: "FGT_600F-v7.4.4", processor: "ARM", memGb: 16, ports: 18, uplinks: 2, ifName: (i) => `port${i + 1}`, ifLong: (i) => `port${i + 1}`, speed: () => "10Gbps" },
  // --- wireless
  ap9120: { key: "ap9120", vendor: "cisco", family: "ios-xe", platform: "c9120", model: "C9120AXI-E", devType: "ap", versions: ["17.9.4a"], image: "ap1g7", processor: "ARM", memGb: 1, ports: 1, uplinks: 1, ifName: () => "Gi0", ifLong: () => "GigabitEthernet0", speed: () => "1Gbps" },
};

export const CITIES: [string, number][] = [
  ["PRAHA", 62], ["BRNO", 24], ["OSTRAVA", 18], ["PLZEN", 11], ["LIBEREC", 7], ["OLOMOUC", 7], ["CESKE-BUDEJOVICE", 6],
  ["HRADEC-KRALOVE", 6], ["USTI-NAD-LABEM", 6], ["PARDUBICE", 6], ["ZLIN", 5], ["HAVIROV", 4], ["KLADNO", 4], ["MOST", 4],
  ["OPAVA", 3], ["FRYDEK-MISTEK", 3], ["KARVINA", 3], ["JIHLAVA", 4], ["TEPLICE", 3], ["DECIN", 3], ["KARLOVY-VARY", 4],
  ["CHOMUTOV", 3], ["JABLONEC", 3], ["MLADA-BOLESLAV", 3], ["PROSTEJOV", 2], ["PREROV", 2], ["CESKA-LIPA", 2], ["TREBIC", 2],
  ["TABOR", 2], ["ZNOJMO", 2], ["KOLIN", 2], ["PRIBRAM", 2], ["CHEB", 2], ["PISEK", 2], ["TRUTNOV", 2], ["KROMERIZ", 2],
  ["VSETIN", 2], ["SUMPERK", 2], ["UHERSKE-HRADISTE", 2], ["BRECLAV", 2], ["HODONIN", 2], ["LITOMERICE", 2], ["NACHOD", 2],
  ["BENESOV", 2], ["BEROUN", 2], ["MELNIK", 2], ["KUTNA-HORA", 1], ["RAKOVNIK", 1], ["STRAKONICE", 1], ["KLATOVY", 1],
  ["DOMAZLICE", 1], ["JINDRICHUV-HRADEC", 1], ["HAVLICKUV-BROD", 1], ["ZDAR-NAD-SAZAVOU", 1], ["SVITAVY", 1], ["ORLOVA", 1],
  ["BOHUMIN", 1], ["TRINEC", 1], ["NOVY-JICIN", 1], ["VALASSKE-MEZIRICI", 1], ["BLANSKO", 1], ["VYSKOV", 1], ["KOPRIVNICE", 1],
];

export const HOST_VENDORS: Record<string, string[]> = {
  pos: ["NCR", "Diebold Nixdorf", "Toshiba Global Commerce"],
  office: ["Dell", "HP", "Lenovo"],
  scanner: ["Zebra Technologies", "Honeywell"],
  selfcheckout: ["NCR", "Diebold Nixdorf"],
  cctv: ["Axis Communications", "Hikvision", "Bosch Security"],
  iot: ["Danfoss", "Siemens", "Carel"],
  server: ["Dell", "HPE", "Cisco Systems"],
};
