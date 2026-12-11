import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { connection } from "next/server";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Jornada from "@/components/Jornada";
import BeltProgressionGuide from "@/components/blog/BeltProgressionGuide";
import VideoStories from "@/components/blog/VideoStories";
import { getAllPosts, type BlogContentBlock } from "@/lib/blog";
import { getPublicCmsPost } from "@/lib/cms";
import { BLOG_DONJAK_SLUG, getPublishedDonjakLevels } from "@/lib/blog-admin";
import { GRADUATION_MIGRATED_BLOG_SLUGS } from "@/lib/graduation/constants";

type PageProps = { params: Promise<{ slug: string }> };

function getMigratedCategorySlug(slug: string): string | null {
  return Object.prototype.hasOwnProperty.call(GRADUATION_MIGRATED_BLOG_SLUGS, slug)
    ? GRADUATION_MIGRATED_BLOG_SLUGS[slug]
    : null;
}

export function generateStaticParams() {
  return getAllPosts()
    .filter((post) => !getMigratedCategorySlug(post.slug))
    .map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (getMigratedCategorySlug(slug)) return {};
  const post = await getPublicCmsPost(slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
  };
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit", month: "long", year: "numeric",
  });
}

function renderMarkdown(markdown: string) {
  const html = marked.parse(markdown, { async: false }) as string;
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "h1", "figure", "figcaption", "img"],
    allowedAttributes: {
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt", "title"],
      "*": ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }),
    },
  });
}

function RenderBlock({ block }: { block: BlogContentBlock }) {
  if (block.type === "text") {
    return block.markdown.trim() ? (
      <div className="prose-blog mx-auto max-w-[860px] font-sans text-base leading-relaxed text-muted" dangerouslySetInnerHTML={{ __html: renderMarkdown(block.markdown) }} />
    ) : null;
  }
  if (block.type === "image") {
    if (!block.src) return null;
    return (
      <figure className="mx-auto w-full max-w-[900px]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-surface sm:aspect-[16/10]">
          <Image src={block.src} alt={block.alt} fill sizes="(max-width: 900px) 92vw, 900px" unoptimized className="object-contain" />
        </div>
        {block.caption && <figcaption className="mt-3 text-center font-sans text-sm leading-relaxed text-muted">{block.caption}</figcaption>}
      </figure>
    );
  }
  if (block.type === "gallery") {
    const images = block.images.filter((image) => image.src);
    if (!images.length) return null;
    return (
      <section className="bg-surface px-5 py-10 sm:rounded-2xl sm:px-8" aria-label={block.title || "Galeria de fotos"}>
        <h2 className="font-display text-2xl text-ink sm:text-3xl">{block.title || "Galeria de fotos"}</h2>
        <div className="mt-6 grid grid-cols-1 items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <figure key={`${block.id}-${index}`} className="mx-auto w-full max-w-[360px]">
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line bg-paper">
                <Image src={image.src} alt={image.alt} fill sizes="(max-width: 640px) 88vw, (max-width: 1024px) 44vw, 30vw" unoptimized className="object-contain" />
              </div>
              {image.caption && <figcaption className="mt-3 font-sans text-sm leading-relaxed text-muted">{image.caption}</figcaption>}
            </figure>
          ))}
        </div>
      </section>
    );
  }
  if (block.type === "photo-album") {
    if (!block.title || !block.url) return null;
    return (
      <a href={block.url} target="_blank" rel="noreferrer" className="group flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-line bg-surface p-6 transition hover:border-navy-light hover:shadow-sm sm:p-8">
        <div className="flex min-w-[220px] flex-1 items-start gap-4">
          <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-navy-deep text-paper">↗</span>
          <span><span className="block font-display text-xl text-ink">{block.title}</span><span className="mt-1 block font-sans text-sm leading-relaxed text-muted">{block.description || "Veja as fotos deste evento no álbum compartilhado."}</span></span>
        </div>
        <span className="font-sans text-sm font-semibold text-red group-hover:text-red-deep">Abrir álbum no Google Fotos →</span>
      </a>
    );
  }
  if (block.type === "stories") {
    if (block.placement === "hero" || !block.stories.length) return null;
    return <VideoStories stories={block.stories} heading={block.title || "Stories da publicação"} description={block.description || "Toque em uma bolinha para assistir aos vídeos."} />;
  }
  if (block.type === "donjak-guide") {
    return <BeltProgressionGuide
      description="Escolha uma faixa para ir direto à lista. Cada item mantém a ordem apresentada no material de estudo."
      heading="Sequências por graduação"
      idPrefix="donjak"
      itemLabel="sequências"
      levels={block.levels}
      note={{ title: "Observação técnica", text: "A referência marca para conferência do instrutor a distribuição da Base na faixa branca e os lados Bande/Baro das combinações a partir da faixa azul. Siga a orientação do Mestre e dos instrutores no treino." }}
    />;
  }
  return <BeltProgressionGuide
    description="Selecione uma faixa para consultar as técnicas de chutes correspondentes."
    heading="Técnicas de chutes por faixa"
    idPrefix="bal-ki-sul"
    itemLabel="técnicas"
    levels={block.levels}
  />;
}

export default async function BlogPostPage({ params }: PageProps) {
  await connection();
  const { slug } = await params;
  const migratedCategorySlug = getMigratedCategorySlug(slug);
  if (migratedCategorySlug) {
    permanentRedirect(
      `/graduacao?modo=categoria&categoria=${encodeURIComponent(migratedCategorySlug)}`,
    );
  }
  let post = await getPublicCmsPost(slug);
  if (!post) notFound();

  if (slug === BLOG_DONJAK_SLUG) {
    const publishedLevels = await getPublishedDonjakLevels();
    if (publishedLevels) {
      post = {
        ...post,
        donjakLevels: publishedLevels,
        contentBlocks: post.contentBlocks?.map((block) => block.type === "donjak-guide" ? { ...block, levels: publishedLevels } : block),
      };
    }
  }

  const isKibonDonjak = post.slug === BLOG_DONJAK_SLUG;
  const hasMosaic = post.mosaic.length >= 6;
  const blocks = post.contentBlocks;
  const heroStoryBlocks = blocks?.filter((block) => block.type === "stories" && block.placement === "hero") ?? [];
  const heroStories = heroStoryBlocks.length
    ? heroStoryBlocks.flatMap((block) => block.type === "stories" ? block.stories : [])
    : blocks ? [] : post.videoStories;
  const heroStoriesHeading = heroStoryBlocks.find((block) => block.type === "stories")?.type === "stories"
    ? (heroStoryBlocks.find((block) => block.type === "stories") as Extract<BlogContentBlock, { type: "stories" }>).title
    : "Stories do festival";
  const heroStoriesDescription = heroStoryBlocks.find((block) => block.type === "stories")?.type === "stories"
    ? (heroStoryBlocks.find((block) => block.type === "stories") as Extract<BlogContentBlock, { type: "stories" }>).description
    : undefined;
  const hasBeltGuide = post.donjakLevels.length > 0 || post.balKiSulLevels.length > 0;
  const heroLayout = hasMosaic
    ? "mx-auto max-w-[1200px]"
    : `mx-auto ${post.coverImage ? "grid max-w-[1200px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.72fr)] lg:gap-16" : isKibonDonjak ? "max-w-[960px]" : "max-w-[860px]"}`;
  const heroVideoClip = heroStories.flatMap((story) => story.clips).find((clip) => clip.video.toLowerCase().endsWith(".mp4"));

  return (
    <>
      <Header />
      <main>
        <section className="relative isolate overflow-hidden bg-navy-deep px-6 pb-14 pt-32 sm:px-10 lg:px-18 lg:pb-16 lg:pt-36">
          {hasMosaic && heroVideoClip && (
            <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
              <video autoPlay loop muted playsInline preload="metadata" poster={heroVideoClip.poster || undefined} className="festival-hero-video size-full scale-[1.04] object-cover opacity-55">
                <source src={heroVideoClip.video} type="video/mp4" />
              </video>
              <div className="absolute inset-0 bg-navy-deep/65" />
              <div className="absolute inset-0 bg-gradient-to-b from-navy-deep/30 via-navy-deep/65 to-navy-deep" />
            </div>
          )}
          <div className={heroLayout}>
            <div className={heroStories.length > 0 ? "grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)] lg:gap-12" : ""}>
              <div className={`flex flex-col gap-4 ${hasMosaic ? "max-w-[840px]" : ""}`}>
                <div className="flex flex-col items-start gap-1 font-sans text-[13px] font-medium tracking-[0.1em] text-red sm:flex-row sm:items-center sm:gap-3">
                  <span>{post.categoryName || post.cluster}</span><span className="text-white/30">·</span><span className="text-white/60">{formatDate(post.date)}</span>
                </div>
                <h1 className={`${isKibonDonjak ? "max-w-[920px]" : "max-w-[860px]"} font-display text-3xl leading-[1.2] text-paper sm:text-[38px]`}>{post.title}</h1>
                <p className="max-w-[700px] font-sans text-base leading-relaxed text-white/75 sm:text-lg">{post.description}</p>
              </div>
              {heroStories.length > 0 && <VideoStories stories={heroStories} heading={heroStoriesHeading || "Stories da publicação"} description={heroStoriesDescription} />}
            </div>
            {hasMosaic ? (
              <figure className="mt-8 sm:mt-10">
                <div className="scroll-carousel -mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 pb-3 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-6">
                  {post.mosaic.map((image, index) => (
                    <div key={image.src} className={`festival-mosaic-tile group relative aspect-[9/16] w-[39vw] max-w-[190px] shrink-0 snap-start overflow-hidden rounded-xl border border-white/10 bg-white/5 sm:w-auto sm:max-w-none ${index === 1 || index === 4 ? "sm:translate-y-2" : ""}`} style={{ animationDelay: `${index * 90}ms` }}>
                      <Image src={image.src} alt={image.alt} fill sizes={image.zoom ? "100vw" : "(max-width: 639px) 31vw, (max-width: 1023px) 15vw, 16vw"} preload={index === 0} unoptimized className="object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.045]" style={image.zoom ? { transform: `scale(${image.zoom})`, transformOrigin: image.focus ?? "center center" } : undefined} />
                    </div>
                  ))}
                </div>
                <figcaption className="sr-only">Registros em fotos do evento da União Andrade.</figcaption>
              </figure>
            ) : post.coverImage ? (
              <figure className="mx-auto w-full max-w-[370px] lg:justify-self-end">
                <div className="relative mx-auto aspect-[9/16] max-h-[580px] w-full overflow-hidden rounded-2xl border border-white/10 shadow-[0_18px_38px_oklch(0.05_0.02_264/0.32)]">
                  <Image src={post.coverImage} fill alt={post.coverAlt ?? post.title} sizes="(max-width: 1024px) 80vw, 32vw" preload unoptimized className="object-contain" />
                </div>
                {post.coverCaption && <figcaption className="mt-3 text-center font-sans text-xs leading-relaxed text-white/60">{post.coverCaption}</figcaption>}
              </figure>
            ) : null}
          </div>
        </section>

        <article className="px-6 py-14 sm:px-10 sm:py-16 lg:px-18">
          <div className={`mx-auto space-y-10 ${hasBeltGuide ? "max-w-[1120px]" : "max-w-[1000px]"}`}>
            {blocks ? blocks.map((block) => <RenderBlock key={block.id} block={block} />) : <>
              <div className={`prose-blog mx-auto ${isKibonDonjak ? "max-w-[860px]" : "max-w-[720px]"} font-sans text-base leading-relaxed text-muted`} dangerouslySetInnerHTML={{ __html: renderMarkdown(post.content) }} />
              {post.donjakLevels.length > 0 && <BeltProgressionGuide description="Escolha uma faixa para ir direto à lista. Cada item mantém a ordem apresentada no material de estudo." heading="Sequências por graduação" idPrefix="donjak" itemLabel="sequências" levels={post.donjakLevels} note={{ title: "Observação técnica", text: "A referência marca para conferência do instrutor a distribuição da Base na faixa branca e os lados Bande/Baro das combinações a partir da faixa azul. Siga a orientação do Mestre e dos instrutores no treino." }} />}
              {post.balKiSulLevels.length > 0 && <BeltProgressionGuide description="Selecione uma faixa para consultar as técnicas de chutes correspondentes." heading="Técnicas de chutes por faixa" idPrefix="bal-ki-sul" itemLabel="técnicas" levels={post.balKiSulLevels} />}
            </>}
          </div>
          <div className="mx-auto mt-10 max-w-[860px]">
            <Link href={post.relatedHref} className="font-sans text-sm font-semibold text-red hover:text-red-deep">Ver {post.relatedLabel} →</Link>
          </div>
        </article>

        {!blocks && post.videoStories.length > 0 && !hasMosaic && <VideoStories stories={post.videoStories} heading="Stories da publicação" />}
        {!blocks && post.gallery.length > 0 && (
          <section className="bg-surface px-6 py-16 sm:px-10 lg:px-18 lg:py-20">
            <div className="mx-auto max-w-[1200px]"><h2 className="font-display text-2xl text-ink sm:text-3xl">Registros do evento</h2>
              <div className="mt-8 grid grid-cols-1 items-start gap-8 sm:grid-cols-2 lg:grid-cols-3">
                {post.gallery.map((image) => <figure key={image.src} className="mx-auto w-full max-w-[360px]"><div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-line"><Image src={image.src} alt={image.alt} fill sizes="(max-width: 640px) 88vw, (max-width: 1024px) 44vw, 30vw" unoptimized className="object-contain" /></div><figcaption className="mt-3 font-sans text-sm leading-relaxed text-muted">{image.caption}</figcaption></figure>)}
              </div>
            </div>
          </section>
        )}
        <Jornada />
      </main>
      <Footer />
    </>
  );
}
