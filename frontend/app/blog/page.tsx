import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { connection } from "next/server";
import { CLUSTER_LABELS } from "@/lib/blog";
import { getPublicCmsPosts } from "@/lib/cms";
import { GRADUATION_MIGRATED_BLOG_SLUGS } from "@/lib/graduation/constants";
import { getRoute } from "@/lib/routes";

const route = getRoute("/blog");

export const metadata: Metadata = {
  title: route.title,
  description: route.description,
  alternates: { canonical: route.href },
};

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default async function BlogPage() {
  await connection();
  const allPosts = await getPublicCmsPosts();
  const posts = allPosts.filter(
    (post) => !Object.prototype.hasOwnProperty.call(GRADUATION_MIGRATED_BLOG_SLUGS, post.slug),
  );
  const categoryLabel = (post: (typeof posts)[number]) => post.categoryName || CLUSTER_LABELS[post.cluster];
  const categories = [...new Set(posts.map(categoryLabel))];

  return (
    <>
      <Header />
      <main>
        <section className="bg-navy-deep px-6 pb-14 pt-32 sm:px-10 lg:px-18 lg:pt-36">
          <div className="mx-auto flex max-w-[760px] flex-col gap-5">
            <span className="font-sans text-[13px] font-medium tracking-[0.14em] text-red">
              BLOG
            </span>
            <h1 className="font-display text-4xl leading-[1.15] text-paper sm:text-[42px]">
              Blog da União Andrade
            </h1>
            <p className="max-w-[620px] font-sans text-base leading-relaxed text-white/85 sm:text-lg">
              Perguntas reais sobre Taekwondo infantil, Taekwondo para adultos
              e a técnica do Taekwondo Kukkiwon Old School, respondidas por
              quem ensina.
            </p>
          </div>
        </section>

        {categories.map((category, i) => {
          const categoryPosts = posts.filter((post) => categoryLabel(post) === category);

          return (
            <section key={category} className={`px-6 py-16 sm:px-10 lg:px-18 ${i % 2 === 1 ? "bg-surface" : ""}`}>
              <div className="mx-auto max-w-[1200px]">
                <h2 className="font-display text-2xl text-ink sm:text-3xl">
                  {category}
                </h2>
                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
                  {categoryPosts.map((post) => (
                    <Link
                      key={post.slug}
                      href={`/blog/${post.slug}`}
                      className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-7 transition-shadow hover:shadow-[0_12px_32px_oklch(0.2_0.03_264/0.08)]"
                    >
                      <span className="font-sans text-xs text-muted">{formatDate(post.date)}</span>
                      <h3 className="font-display text-lg text-ink">{post.title}</h3>
                      <p className="font-sans text-sm leading-relaxed text-muted">{post.description}</p>
                      <span className="mt-1 font-sans text-sm font-semibold text-red">
                        Ler artigo →
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          );
        })}
      </main>
      <Footer />
    </>
  );
}
