import type { MetadataRoute } from "next";

const BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://sami.iglesiariodevida.org";

export default function sitemap(): MetadataRoute.Sitemap {
  const ahora = new Date();
  return [
    {
      url: `${BASE_URL}/`,
      lastModified: ahora,
      changeFrequency: "weekly",
      priority: 1
    },
    {
      url: `${BASE_URL}/login`,
      lastModified: ahora,
      changeFrequency: "monthly",
      priority: 0.8
    },
    {
      url: `${BASE_URL}/privacidad`,
      lastModified: ahora,
      changeFrequency: "yearly",
      priority: 0.5
    },
    {
      url: `${BASE_URL}/terminos`,
      lastModified: ahora,
      changeFrequency: "yearly",
      priority: 0.5
    }
  ];
}
