import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

const PATHS = ["/", "/index", "/address", "/prove", "/evidence", "/docs", "/roadmap", "/token"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((p) => ({ url: `${BRAND.url}${p === "/" ? "" : p}`, changeFrequency: p === "/index" ? "daily" : "weekly", priority: p === "/" ? 1 : 0.7 }));
}
