import type { MetadataRoute } from "next";

const BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
  "https://sami.iglesiariodevida.org";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/login", "/privacidad", "/terminos"],
        disallow: [
          "/dashboard",
          "/personas",
          "/ministerios",
          "/agenda",
          "/familias",
          "/reportes",
          "/consejeria",
          "/usuarios",
          "/configuracion",
          "/api"
        ]
      }
    ],
    sitemap: `${BASE_URL}/sitemap.xml`
  };
}
