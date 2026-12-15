import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { ROUTES } from "@/lib/routes";
import { getPublicCmsPosts } from "@/lib/cms";
import { GRADUATION_MIGRATED_BLOG_SLUGS } from "@/lib/graduation/constants";

const siteUrl = "https://www.uniaoandrade.com.br";

const PRIORITY: Record<string, number> = {
  "/": 1,
  "/taekwondo-catanduva": 0.9,
  "/graduacao": 0.9,
  "/graduacao/treinar": 0.7,
  "/taekwondo-infantil-catanduva": 0.8,
  "/taekwondo-adulto-catanduva": 0.8,
  "/sobre": 0.6,
  "/contato": 0.5,
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const allPosts = await getPublicCmsPosts();
  const posts = allPosts.filter(
    (post) => !Object.prototype.hasOwnProperty.call(GRADUATION_MIGRATED_BLOG_SLUGS, post.slug),
  );
  const routeEntries: MetadataRoute.Sitemap = ROUTES.map((route) => ({
    url: `${siteUrl}${route.href === "/" ? "" : route.href}`,
    lastModified: new Date(),
    changeFrequency: "monthly",
    priority: PRIORITY[route.href] ?? 0.5,
  }));

  const postEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${siteUrl}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: "yearly",
    priority: 0.4,
  }));

  return [...routeEntries, ...postEntries];
}
