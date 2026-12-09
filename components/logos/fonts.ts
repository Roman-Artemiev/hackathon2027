import { Bricolage_Grotesque, Fraunces, Gluten, Shrikhand, Unbounded } from "next/font/google";
import type { CSSProperties } from "react";
import type { GrinchFont } from "./grinch/types";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", weight: ["400", "600", "800"] });
const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-unbounded", weight: ["500", "600", "800"] });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", weight: ["700", "900"], style: ["normal", "italic"] });
const gluten = Gluten({ subsets: ["latin"], variable: "--font-gluten", weight: ["700", "800"] });
const shrikhand = Shrikhand({ subsets: ["latin"], variable: "--font-shrikhand", weight: "400" });

export const fontVars = [bricolage, unbounded, fraunces, gluten, shrikhand].map((f) => f.variable).join(" ");

export const WORDMARK: Record<GrinchFont, CSSProperties> = {
  bricolage: { fontFamily: "var(--font-bricolage)", fontWeight: 800, letterSpacing: "-0.03em" },
  unbounded: { fontFamily: "var(--font-unbounded)", fontWeight: 600, letterSpacing: "-0.02em" },
  fraunces: { fontFamily: "var(--font-fraunces)", fontWeight: 900, letterSpacing: "-0.02em" },
  gluten: { fontFamily: "var(--font-gluten)", fontWeight: 800 },
  shrikhand: { fontFamily: "var(--font-shrikhand)" },
};
