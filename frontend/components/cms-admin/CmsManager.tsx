"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { BlogContentBlock, BlogGalleryImage, BlogMosaicImage, BlogVideoClip, BlogVideoStory } from "@/lib/blog";
import type { CmsAdminData, CmsCategory, CmsEvent, CmsPublication } from "@/lib/cms-types";
import Logo from "@/components/Logo";
import MediaField from "@/components/cms-admin/MediaField";

type CmsManagerProps = { mode: "events" | "publications" };
type View = "list" | "editor" | "categories";

const controlClass = "w-full rounded-lg border border-line bg-white px-3 py-2.5 font-sans text-sm text-ink outline-none focus:border-navy-light focus:ring-2 focus:ring-navy-light/15";
const labelClass = "mb-1.5 block font-sans text-sm font-semibold text-ink";
const buttonClass = "rounded-lg bg-navy-deep px-4 py-2.5 font-sans text-sm font-semibold text-white transition hover:bg-navy disabled:cursor-wait disabled:opacity-60";
const secondaryButtonClass = "rounded-lg border border-line bg-white px-4 py-2.5 font-sans text-sm font-semibold text-ink transition hover:border-navy-light disabled:opacity-50";

function makeSlug(value: string) {
  return value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function newPublication(categoryId: string): CmsPublication {
  return {
    slug: "", title: "", description: "", date: today(), cluster: "tecnico",
    relatedHref: "/taekwondo-catanduva", relatedLabel: "Taekwondo em Catanduva",
    content: "", mosaic: [], gallery: [], videoStories: [], donjakLevels: [], balKiSulLevels: [],
    contentBlocks: [{ id: crypto.randomUUID(), type: "text", markdown: "" }],
    categoryId, categoryName: "", status: "draft", updatedAt: null,
  };
}

function newEvent(categoryId: string): CmsEvent {
  return {
    id: "", slug: "", title: "", description: "", eventDate: today(), categoryId,
    categoryName: "", status: "draft", adminPath: null, updatedAt: "",
  };
}

async function sendAction(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/cms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({})) as { error?: string; slug?: string };
  if (!response.ok) throw new Error(result.error || "Não foi possível salvar as alterações.");
  return result;
}

function Field({ label, value, onChange, type = "text", placeholder }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={controlClass} />
    </label>
  );
}

function LongField({ label, value, onChange, placeholder, rows = 5 }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} rows={rows} className={`${controlClass} resize-y leading-relaxed`} />
    </label>
  );
}

function ImageDetails({ image, onChange, onRemove, blobConfigured, index }: {
  image: BlogGalleryImage; onChange: (next: BlogGalleryImage) => void; onRemove: () => void; blobConfigured: boolean; index: number;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-sans text-sm font-semibold text-ink">Foto {index + 1}</p>
        <button type="button" className="font-sans text-xs font-semibold text-red-deep underline underline-offset-4" onClick={onRemove}>Remover foto</button>
      </div>
      <MediaField label="Arquivo ou link da foto" kind="image" value={image.src} onChange={(src) => onChange({ ...image, src })} blobConfigured={blobConfigured} />
      <Field label="Descrição da foto" value={image.alt} onChange={(alt) => onChange({ ...image, alt })} placeholder="O que aparece na imagem" />
      <Field label="Legenda" value={image.caption} onChange={(caption) => onChange({ ...image, caption })} placeholder="Opcional" />
    </div>
  );
}

function MosaicEditor({ image, onChange, onRemove, onMove, blobConfigured, index, count }: {
  image: BlogMosaicImage;
  onChange: (next: BlogMosaicImage) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
  blobConfigured: boolean;
  index: number;
  count: number;
}) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="font-sans text-sm font-semibold text-ink">Foto {index + 1}</p>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Mover foto para a esquerda" disabled={index === 0} onClick={() => onMove(-1)} className="grid size-8 place-items-center rounded-md border border-line disabled:opacity-35">←</button>
          <button type="button" aria-label="Mover foto para a direita" disabled={index === count - 1} onClick={() => onMove(1)} className="grid size-8 place-items-center rounded-md border border-line disabled:opacity-35">→</button>
          <button type="button" className="font-sans text-xs font-semibold text-red-deep underline underline-offset-4" onClick={onRemove}>Remover</button>
        </div>
      </div>
      <MediaField label="Arquivo ou link direto da foto" kind="image" value={image.src} onChange={(src) => onChange({ ...image, src })} blobConfigured={blobConfigured} />
      <div className="mt-3"><Field label="Descrição da foto" value={image.alt} onChange={(alt) => onChange({ ...image, alt })} placeholder="O que aparece na imagem" /></div>
    </div>
  );
}

function ClipEditor({ clip, onChange, onRemove, blobConfigured, index }: {
  clip: BlogVideoClip; onChange: (next: BlogVideoClip) => void; onRemove: () => void; blobConfigured: boolean; index: number;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-sans text-sm font-semibold text-ink">Vídeo {index + 1}</p>
        <button type="button" className="font-sans text-xs font-semibold text-red-deep underline underline-offset-4" onClick={onRemove}>Remover vídeo</button>
      </div>
      <MediaField label="Arquivo ou link do vídeo" kind="video" value={clip.video} onChange={(video) => onChange({ ...clip, video })} blobConfigured={blobConfigured} />
      <MediaField label="Capa do vídeo" kind="image" value={clip.poster} onChange={(poster) => onChange({ ...clip, poster })} blobConfigured={blobConfigured} />
      <Field label="Descrição do vídeo" value={clip.alt} onChange={(alt) => onChange({ ...clip, alt })} placeholder="Opcional" />
    </div>
  );
}

function BlockEditor({ block, onChange, blobConfigured }: {
  block: BlogContentBlock; onChange: (next: BlogContentBlock) => void; blobConfigured: boolean;
}) {
  if (block.type === "text") {
    return <LongField label="Texto do artigo" value={block.markdown} onChange={(markdown) => onChange({ ...block, markdown })} rows={11} placeholder="Escreva o conteúdo. Você pode usar títulos com ##, listas com - e negrito com **texto**." />;
  }
  if (block.type === "image") {
    const image = { src: block.src, alt: block.alt, caption: block.caption };
    return <ImageDetails image={image} index={0} blobConfigured={blobConfigured} onChange={(next) => onChange({ ...block, ...next })} onRemove={() => onChange({ ...block, src: "" })} />;
  }
  if (block.type === "gallery") {
    return (
      <div className="space-y-4">
        <Field label="Título da galeria" value={block.title} onChange={(title) => onChange({ ...block, title })} placeholder="Fotos do evento" />
        {block.images.map((image, index) => (
          <ImageDetails
            key={`${block.id}-image-${index}`}
            image={image}
            index={index}
            blobConfigured={blobConfigured}
            onChange={(next) => onChange({ ...block, images: block.images.map((item, itemIndex) => itemIndex === index ? next : item) })}
            onRemove={() => onChange({ ...block, images: block.images.filter((_, itemIndex) => itemIndex !== index) })}
          />
        ))}
        <button type="button" className={secondaryButtonClass} onClick={() => onChange({ ...block, images: [...block.images, { src: "", alt: "", caption: "" }] })}>Adicionar foto</button>
      </div>
    );
  }
  if (block.type === "photo-album") {
    return (
      <div className="space-y-4">
        <Field label="Título do álbum" value={block.title} onChange={(title) => onChange({ ...block, title })} placeholder="Fotos do evento" />
        <LongField label="Descrição" value={block.description} onChange={(description) => onChange({ ...block, description })} rows={2} placeholder="Opcional" />
        <Field label="Link compartilhado do Google Fotos" value={block.url} onChange={(url) => onChange({ ...block, url })} placeholder="https://photos.app.goo.gl/..." />
      </div>
    );
  }
  if (block.type === "stories") {
    const updateStory = (index: number, story: BlogVideoStory) => onChange({ ...block, stories: block.stories.map((item, itemIndex) => itemIndex === index ? story : item) });
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título da seção" value={block.title} onChange={(title) => onChange({ ...block, title })} placeholder="Stories do festival" />
          <label className="block">
            <span className={labelClass}>Onde mostrar</span>
            <select value={block.placement ?? "inline"} onChange={(event) => onChange({ ...block, placement: event.target.value as "hero" | "inline" })} className={controlClass}>
              <option value="inline">No corpo do artigo</option>
              <option value="hero">Ao lado do título</option>
            </select>
          </label>
        </div>
        <LongField label="Orientação para os leitores" value={block.description} onChange={(description) => onChange({ ...block, description })} rows={2} placeholder="Toque em uma bolinha para assistir aos vídeos agrupados por movimento." />
        {block.stories.map((story, storyIndex) => (
          <section key={`${block.id}-story-${storyIndex}`} className="space-y-4 rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[220px] flex-1"><Field label={`Nome do grupo ${storyIndex + 1}`} value={story.title} onChange={(title) => updateStory(storyIndex, { ...story, title })} placeholder="Luta com bastão" /></div>
              <button type="button" className="mb-2 font-sans text-xs font-semibold text-red-deep underline underline-offset-4" onClick={() => onChange({ ...block, stories: block.stories.filter((_, index) => index !== storyIndex) })}>Remover grupo</button>
            </div>
            <Field label="Descrição do grupo" value={story.description} onChange={(description) => updateStory(storyIndex, { ...story, description })} placeholder="Opcional" />
            {story.clips.map((clip, clipIndex) => (
              <ClipEditor
                key={`${block.id}-story-${storyIndex}-clip-${clipIndex}`}
                clip={clip}
                index={clipIndex}
                blobConfigured={blobConfigured}
                onChange={(next) => updateStory(storyIndex, { ...story, clips: story.clips.map((item, index) => index === clipIndex ? next : item) })}
                onRemove={() => updateStory(storyIndex, { ...story, clips: story.clips.filter((_, index) => index !== clipIndex) })}
              />
            ))}
            <button type="button" className={secondaryButtonClass} onClick={() => updateStory(storyIndex, { ...story, clips: [...story.clips, { video: "", poster: "", alt: "" }] })}>Adicionar vídeo a este grupo</button>
          </section>
        ))}
        <button type="button" className={secondaryButtonClass} onClick={() => onChange({ ...block, stories: [...block.stories, { title: "", description: "", clips: [{ video: "", poster: "", alt: "" }] }] })}>Adicionar grupo de movimentos</button>
      </div>
    );
  }
  const name = block.type === "donjak-guide" ? "Kibon Donjak" : "Bal Ki Sul";
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="font-sans text-sm font-semibold text-ink">Guia técnico: {name}</p>
      <p className="mt-1 font-sans text-sm leading-relaxed text-muted">As faixas e sequências permanecem neste artigo. Para alterar movimentos ou vídeos associados, use o editor técnico especializado.</p>
      {block.type === "donjak-guide" && <Link href="/admin/blog" className="mt-3 inline-block font-sans text-sm font-semibold text-red underline underline-offset-4">Abrir editor técnico Kibon Donjak →</Link>}
    </div>
  );
}

function blankBlock(type: "text" | "image" | "gallery" | "photo-album" | "stories"): BlogContentBlock {
  const id = crypto.randomUUID();
  if (type === "text") return { id, type, markdown: "" };
  if (type === "image") return { id, type, src: "", alt: "", caption: "" };
  if (type === "gallery") return { id, type, title: "", images: [] };
  if (type === "photo-album") return { id, type, title: "", description: "", url: "" };
  return { id, type, placement: "inline", title: "", description: "", stories: [{ title: "", description: "", clips: [{ video: "", poster: "", alt: "" }] }] };
}

export default function CmsManager({ mode }: CmsManagerProps) {
  const isPublicationMode = mode === "publications";
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [data, setData] = useState<CmsAdminData | null>(null);
  const [view, setView] = useState<View>("list");
  const [publication, setPublication] = useState<CmsPublication | null>(null);
  const [event, setEvent] = useState<CmsEvent | null>(null);
  const [currentSlug, setCurrentSlug] = useState("");
  const [currentEventId, setCurrentEventId] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [editingCategory, setEditingCategory] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    const response = await fetch("/api/admin/cms", { cache: "no-store" });
    const result = await response.json() as CmsAdminData & { error?: string };
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar o painel.");
    setData(result);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/open-andrade/session", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (result: { authenticated?: boolean }) => {
        if (!active) return;
        setAuthenticated(Boolean(result.authenticated));
        if (result.authenticated) await loadData();
      })
      .catch(() => { if (active) setError("Não foi possível verificar a sessão administrativa."); });
    return () => { active = false; };
  }, [loadData]);

  const categories = isPublicationMode ? data?.publicationCategories ?? [] : data?.eventCategories ?? [];

  async function login(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/open-andrade/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível entrar.");
      setAuthenticated(true); setPassword(""); await loadData();
    } catch (loginError) { setError(loginError instanceof Error ? loginError.message : "Não foi possível entrar."); }
    finally { setBusy(false); }
  }

  function startNew() {
    setError(""); setNotice("");
    if (isPublicationMode) {
      setCurrentSlug(""); setPublication(newPublication(categories[0]?.id ?? ""));
    } else {
      setCurrentEventId(""); setEvent(newEvent(categories[0]?.id ?? ""));
    }
    setView("editor");
  }

  function editPublication(item: CmsPublication) {
    setCurrentSlug(item.slug); setPublication({ ...item, contentBlocks: item.contentBlocks ?? [{ id: crypto.randomUUID(), type: "text", markdown: item.content }] }); setError(""); setNotice(""); setView("editor");
  }

  function editEvent(item: CmsEvent) {
    setCurrentEventId(item.id); setEvent({ ...item }); setError(""); setNotice(""); setView("editor");
  }

  async function saveCurrent(eventForm: FormEvent<HTMLFormElement>) {
    eventForm.preventDefault(); if ((!publication && isPublicationMode) || (!event && !isPublicationMode)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (publication) {
        const result = await sendAction({ action: "save-publication", currentSlug: currentSlug || undefined, publication });
        setCurrentSlug(result.slug ?? publication.slug);
        setPublication({ ...publication, slug: result.slug ?? publication.slug });
        setNotice(publication.status === "published" ? "Publicação salva e publicada no blog." : "Rascunho salvo com segurança.");
      } else if (event) {
        await sendAction({ action: "save-event", currentId: currentEventId || undefined, event });
        const latest = await fetch("/api/admin/cms", { cache: "no-store" }).then((response) => response.json()) as CmsAdminData;
        setData(latest);
        const match = latest.events.find((item) => item.slug === event.slug);
        if (match) { setCurrentEventId(match.id); setEvent(match); }
        setNotice("Evento salvo.");
      }
      await loadData();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }

  async function categoryAction(action: "create" | "rename" | "delete", item?: CmsCategory) {
    setBusy(true); setError(""); setNotice("");
    try {
      await sendAction({
        action: "save-category",
        kind: isPublicationMode ? "publication" : "event",
        categoryAction: action,
        id: item?.id,
        name: action === "rename" && item ? editingCategory.slice(item.id.length + 1) : categoryName,
      });
      setCategoryName(""); setEditingCategory(""); await loadData(); setNotice(action === "delete" ? "Categoria removida." : "Categoria salva.");
    } catch (categoryError) { setError(categoryError instanceof Error ? categoryError.message : "Não foi possível atualizar a categoria."); }
    finally { setBusy(false); }
  }

  async function logout() {
    await fetch("/api/admin/open-andrade/session", { method: "DELETE" });
    setAuthenticated(false); setData(null); setView("list");
  }

  function updateBlock(index: number, next: BlogContentBlock) {
    if (!publication) return;
    const blocks = [...(publication.contentBlocks ?? [])]; blocks[index] = next;
    setPublication({ ...publication, contentBlocks: blocks });
  }

  function moveBlock(index: number, direction: -1 | 1) {
    if (!publication) return;
    const blocks = [...(publication.contentBlocks ?? [])]; const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    setPublication({ ...publication, contentBlocks: blocks });
  }

  function removeBlock(index: number) {
    if (!publication) return;
    setPublication({ ...publication, contentBlocks: (publication.contentBlocks ?? []).filter((_, blockIndex) => blockIndex !== index) });
  }

  if (authenticated === null) {
    return <main className="grid min-h-screen place-items-center bg-[#f3f4f8] px-5"><p className="font-sans text-sm text-muted">Verificando acesso administrativo…</p></main>;
  }

  if (!authenticated) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f3f4f8] px-5 py-10">
        <section className="w-full max-w-[440px] rounded-2xl border border-line bg-white p-7 shadow-sm sm:p-9">
          <Link href="/admin" className="flex items-center gap-3"><Logo className="h-10 w-10" /><span className="font-brand text-sm text-ink">UNIÃO ANDRADE</span></Link>
          <p className="mt-8 font-sans text-xs font-semibold uppercase tracking-[0.16em] text-red">Acesso da equipe</p>
          <h1 className="mt-2 font-display text-2xl text-ink">{isPublicationMode ? "Publicações" : "Eventos"}</h1>
          <p className="mt-2 font-sans text-sm leading-relaxed text-muted">Entre com a senha administrativa para continuar.</p>
          <form onSubmit={(eventForm) => void login(eventForm)} className="mt-6 space-y-4">
            <label className="block"><span className={labelClass}>Senha</span><input type="password" autoComplete="current-password" value={password} onChange={(eventInput) => setPassword(eventInput.target.value)} className={controlClass} required /></label>
            {error && <p role="alert" className="font-sans text-sm text-red-deep">{error}</p>}
            <button type="submit" className={`${buttonClass} w-full`} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
          </form>
          <Link href="/admin" className="mt-5 inline-block font-sans text-sm text-muted underline underline-offset-4">Voltar ao painel</Link>
        </section>
      </main>
    );
  }

  const activeTitle = isPublicationMode ? "Publicações" : "Eventos";
  const blocks = publication?.contentBlocks ?? [];

  return (
    <main className="min-h-screen bg-[#f3f4f8] px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto max-w-[1180px]">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <Link href="/admin" className="flex items-center gap-3" aria-label="Área administrativa">
            <Logo className="h-9 w-9" />
            <span><span className="block font-brand text-sm tracking-wide text-ink">UNIÃO ANDRADE</span><span className="block font-sans text-[10px] tracking-[0.18em] text-red">ÁREA DA EQUIPE</span></span>
          </Link>
          <div className="flex flex-wrap items-center gap-4 font-sans text-sm">
            <Link href="/admin" className="text-muted underline decoration-line underline-offset-4">Painel</Link>
            <button type="button" onClick={() => void logout()} className="text-muted underline decoration-line underline-offset-4">Sair</button>
          </div>
        </header>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-[0.17em] text-red">Gerenciamento do site</p>
            <h1 className="mt-1 font-display text-3xl text-ink sm:text-4xl">{activeTitle}</h1>
            <p className="mt-2 max-w-[720px] font-sans text-sm leading-relaxed text-muted">
              {isPublicationMode ? "Crie artigos com textos, fotos, galerias e vídeos organizados em blocos." : "Organize os eventos e suas categorias. Os registros ficam ligados às categorias no banco de dados."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setView("list"); setError(""); }} className={view === "list" ? buttonClass : secondaryButtonClass}>Conteúdos</button>
            <button type="button" onClick={() => { setView("categories"); setError(""); }} className={view === "categories" ? buttonClass : secondaryButtonClass}>Categorias</button>
            {view !== "editor" && <button type="button" onClick={startNew} className={buttonClass}>+ Novo {isPublicationMode ? "artigo" : "evento"}</button>}
          </div>
        </div>

        {!isPublicationMode && <aside className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-navy-light/20 bg-white p-4">
          <div><p className="font-sans text-sm font-semibold text-ink">Inscrições do Open Andrade</p><p className="mt-1 font-sans text-xs text-muted">Acompanhe alunos e pagamentos no painel atual do evento.</p></div>
          <Link href="/admin/open-andrade" className={secondaryButtonClass}>Abrir inscrições →</Link>
        </aside>}

        {error && <p role="alert" className="mt-5 rounded-lg border border-red/20 bg-red/5 px-4 py-3 font-sans text-sm text-red-deep">{error}</p>}
        {notice && <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 font-sans text-sm text-emerald-800">{notice}</p>}
        {!data && !error && <p className="mt-8 font-sans text-sm text-muted">Carregando dados do banco…</p>}
        {!data && error && <button type="button" className={`${secondaryButtonClass} mt-5`} disabled={busy} onClick={() => { setBusy(true); setError(""); void loadData().catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar o painel.")).finally(() => setBusy(false)); }}>Tentar carregar novamente</button>}

        {data && view === "categories" && (
          <section className="mt-7 rounded-2xl border border-line bg-white p-5 sm:p-7">
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <Field label="Nova categoria" value={categoryName} onChange={setCategoryName} placeholder={isPublicationMode ? "Ex.: Técnicas" : "Ex.: Exames de graduação"} />
              <button type="button" disabled={busy || !categoryName.trim()} className={buttonClass} onClick={() => void categoryAction("create")}>Criar categoria</button>
            </div>
            <div className="mt-6 divide-y divide-line">
              {categories.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-3 py-4">
                  <div className="min-w-[190px] flex-1">
                    {editingCategory.startsWith(`${item.id}|`) ? (
                      <input value={editingCategory.slice(item.id.length + 1)} onChange={(input) => setEditingCategory(`${item.id}|${input.target.value}`)} className={controlClass} />
                    ) : <p className="font-sans text-sm font-semibold text-ink">{item.name}<span className="ml-2 font-normal text-muted">· {item.itemCount} {isPublicationMode ? "publicações" : "eventos"}</span></p>}
                  </div>
                  {editingCategory.startsWith(`${item.id}|`) ? <>
                    <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => void categoryAction("rename", item)}>Salvar nome</button>
                    <button type="button" className={secondaryButtonClass} onClick={() => setEditingCategory("")}>Cancelar</button>
                  </> : <button type="button" className={secondaryButtonClass} onClick={() => setEditingCategory(`${item.id}|${item.name}`)}>Renomear</button>}
                  <button type="button" className="rounded-lg border border-red/20 bg-white px-3 py-2.5 font-sans text-sm font-semibold text-red-deep disabled:cursor-not-allowed disabled:opacity-40" disabled={busy || item.itemCount > 0} title={item.itemCount ? "Mova os conteúdos para outra categoria antes de remover." : "Remover categoria"} onClick={() => void categoryAction("delete", item)}>Remover</button>
                </div>
              ))}
            </div>
          </section>
        )}

        {data && view === "list" && isPublicationMode && (
          <section className="mt-7 space-y-3">
            <div className="rounded-2xl border border-navy-light/20 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-sans text-sm font-semibold text-ink">Conteúdo técnico do Kibon Donjak</p><p className="mt-1 font-sans text-xs text-muted">Movimentos, ordem e vídeos associados continuam no editor especializado.</p></div>
                <Link href="/admin/blog" className={secondaryButtonClass}>Editor técnico →</Link>
              </div>
            </div>
            {data.publications.map((item) => (
              <button key={item.slug} type="button" onClick={() => editPublication(item)} className="flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5 text-left transition hover:border-navy-light hover:shadow-sm">
                <span className="min-w-[220px] flex-1"><span className="block font-display text-lg text-ink">{item.title}</span><span className="mt-1 block font-sans text-xs text-muted">{item.categoryName} · {item.date} · {item.status === "published" ? "Publicado" : "Rascunho"}</span></span>
                <span className="font-sans text-sm font-semibold text-red">Editar →</span>
              </button>
            ))}
            {data.publications.length === 0 && <p className="rounded-xl bg-white p-6 font-sans text-sm text-muted">Nenhuma publicação criada.</p>}
          </section>
        )}

        {data && view === "list" && !isPublicationMode && (
          <section className="mt-7 space-y-3">
            {data.events.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5">
                <button type="button" onClick={() => editEvent(item)} className="min-w-[220px] flex-1 text-left">
                  <span className="block font-display text-lg text-ink">{item.title}</span>
                  <span className="mt-1 block font-sans text-xs text-muted">{item.categoryName} · {item.eventDate} · {item.status === "published" ? "Ativo" : "Rascunho"}</span>
                </button>
                <div className="flex flex-wrap gap-2">
                  {item.adminPath && <Link href={item.adminPath} className={secondaryButtonClass}>Abrir painel →</Link>}
                  <button type="button" onClick={() => editEvent(item)} className={buttonClass}>Editar evento</button>
                </div>
              </div>
            ))}
            {data.events.length === 0 && <p className="rounded-xl bg-white p-6 font-sans text-sm text-muted">Nenhum evento criado.</p>}
          </section>
        )}

        {data && view === "editor" && isPublicationMode && publication && (
          <form onSubmit={(eventForm) => void saveCurrent(eventForm)} className="mt-7 space-y-6">
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-xl text-ink">{currentSlug ? "Editar publicação" : "Nova publicação"}</h2><p className="mt-1 font-sans text-xs text-muted">Os campos e conteúdos ficam salvos como rascunho até você escolher publicar.</p></div><label className="min-w-[170px]"><span className={labelClass}>Situação</span><select value={publication.status} onChange={(input) => setPublication({ ...publication, status: input.target.value as "draft" | "published" })} className={controlClass}><option value="draft">Rascunho</option><option value="published">Publicado</option></select></label></div>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Título" value={publication.title} onChange={(title) => setPublication({ ...publication, title, slug: !publication.slug || publication.slug === makeSlug(publication.title) ? makeSlug(title) : publication.slug })} placeholder="Título do artigo" />
                <Field label="Endereço curto" value={publication.slug} onChange={(slug) => setPublication({ ...publication, slug: makeSlug(slug) })} placeholder="meu-artigo" />
                <Field label="Data" type="date" value={publication.date} onChange={(date) => setPublication({ ...publication, date })} />
                <label className="block"><span className={labelClass}>Categoria</span><select value={publication.categoryId} onChange={(input) => setPublication({ ...publication, categoryId: input.target.value })} className={controlClass}>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              </div>
              <div className="mt-4"><LongField label="Introdução" value={publication.description} onChange={(description) => setPublication({ ...publication, description })} rows={3} placeholder="Uma apresentação curta do artigo" /></div>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div><MediaField label="Foto de capa (opcional)" kind="image" value={publication.coverImage ?? ""} onChange={(coverImage) => setPublication({ ...publication, coverImage })} blobConfigured={data.blobConfigured} /></div>
                <div className="space-y-4"><Field label="Descrição da foto de capa" value={publication.coverAlt ?? ""} onChange={(coverAlt) => setPublication({ ...publication, coverAlt })} placeholder="O que aparece na foto" /><Field label="Legenda da foto" value={publication.coverCaption ?? ""} onChange={(coverCaption) => setPublication({ ...publication, coverCaption })} placeholder="Opcional" /></div>
              </div>
              <details className="mt-5 rounded-xl border border-line p-4">
                <summary className="cursor-pointer font-sans text-sm font-semibold text-ink">Mosaico de fotos no topo do artigo</summary>
                <p className="mt-2 font-sans text-xs leading-relaxed text-muted">Adicione seis ou mais fotos para mostrar o mosaico usado nos artigos de eventos. As setas alteram a sequência.</p>
                <div className="mt-4 space-y-3">
                  {publication.mosaic.map((image, index) => (
                    <MosaicEditor
                      key={`mosaic-${index}`}
                      image={image}
                      index={index}
                      blobConfigured={data.blobConfigured}
                      count={publication.mosaic.length}
                      onChange={(next) => setPublication({ ...publication, mosaic: publication.mosaic.map((item, itemIndex) => itemIndex === index ? next : item) })}
                      onRemove={() => setPublication({ ...publication, mosaic: publication.mosaic.filter((_, itemIndex) => itemIndex !== index) })}
                      onMove={(direction) => {
                        const target = index + direction;
                        if (target < 0 || target >= publication.mosaic.length) return;
                        const next = [...publication.mosaic];
                        [next[index], next[target]] = [next[target], next[index]];
                        setPublication({ ...publication, mosaic: next });
                      }}
                    />
                  ))}
                  {publication.mosaic.length < 12 && <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, mosaic: [...publication.mosaic, { src: "", alt: "" }] })}>Adicionar foto ao mosaico</button>}
                </div>
              </details>
              <details className="mt-5 rounded-xl border border-line p-4">
                <summary className="cursor-pointer font-sans text-sm font-semibold text-ink">Link complementar do artigo</summary>
                <div className="mt-4 grid gap-4 md:grid-cols-2"><Field label="Endereço" value={publication.relatedHref} onChange={(relatedHref) => setPublication({ ...publication, relatedHref })} placeholder="/taekwondo-catanduva" /><Field label="Texto do link" value={publication.relatedLabel} onChange={(relatedLabel) => setPublication({ ...publication, relatedLabel })} placeholder="Taekwondo em Catanduva" /></div>
              </details>
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
              <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-display text-xl text-ink">Conteúdo do artigo</h2><p className="mt-1 font-sans text-sm text-muted">Use as setas para alterar a ordem. Fotos e vídeos aceitam arquivos enviados ou links.</p></div><span className="font-sans text-xs text-muted">{blocks.length} blocos</span></div>
              <div className="mt-5 space-y-4">
                {blocks.map((block, index) => (
                  <section key={block.id} className="rounded-2xl border border-line bg-[#fbfbfc] p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <h3 className="font-sans text-sm font-bold text-ink">{index + 1}. {block.type === "text" ? "Texto" : block.type === "image" ? "Foto" : block.type === "gallery" ? "Galeria" : block.type === "photo-album" ? "Álbum do Google Fotos" : block.type === "stories" ? "Stories em vídeo" : block.type === "donjak-guide" ? "Guia Kibon Donjak" : "Guia Bal Ki Sul"}</h3>
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label="Mover bloco para cima" disabled={index === 0} onClick={() => moveBlock(index, -1)} className="grid size-9 place-items-center rounded-lg border border-line bg-white text-ink disabled:opacity-35">↑</button>
                        <button type="button" aria-label="Mover bloco para baixo" disabled={index === blocks.length - 1} onClick={() => moveBlock(index, 1)} className="grid size-9 place-items-center rounded-lg border border-line bg-white text-ink disabled:opacity-35">↓</button>
                        {!block.type.endsWith("-guide") && <button type="button" onClick={() => removeBlock(index)} className="ml-1 rounded-lg border border-red/20 bg-white px-3 py-2 font-sans text-xs font-semibold text-red-deep">Remover</button>}
                      </div>
                    </div>
                    <BlockEditor block={block} onChange={(next) => updateBlock(index, next)} blobConfigured={data.blobConfigured} />
                  </section>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, contentBlocks: [...blocks, blankBlock("text")] })}>+ Texto</button>
                <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, contentBlocks: [...blocks, blankBlock("image")] })}>+ Foto</button>
                <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, contentBlocks: [...blocks, blankBlock("gallery")] })}>+ Galeria</button>
                <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, contentBlocks: [...blocks, blankBlock("photo-album")] })}>+ Álbum Google Fotos</button>
                <button type="button" className={secondaryButtonClass} onClick={() => setPublication({ ...publication, contentBlocks: [...blocks, blankBlock("stories")] })}>+ Stories em vídeo</button>
              </div>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button type="button" className={secondaryButtonClass} onClick={() => { setView("list"); setPublication(null); setError(""); }}>Voltar para a lista</button>
              <div className="flex flex-wrap gap-2">
                {currentSlug && publication.status === "published" && <Link href={`/blog/${publication.slug}`} target="_blank" className={secondaryButtonClass}>Ver publicação ↗</Link>}
                <button type="submit" className={buttonClass} disabled={busy}>{busy ? "Salvando…" : publication.status === "published" ? "Salvar e publicar" : "Salvar rascunho"}</button>
              </div>
            </div>
          </form>
        )}

        {data && view === "editor" && !isPublicationMode && event && (
          <form onSubmit={(eventForm) => void saveCurrent(eventForm)} className="mt-7 rounded-2xl border border-line bg-white p-5 sm:p-7">
            <div className="mb-5"><h2 className="font-display text-xl text-ink">{currentEventId ? "Editar evento" : "Novo evento"}</h2><p className="mt-1 font-sans text-sm text-muted">Os eventos têm categorias próprias, separadas das categorias das publicações.</p></div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nome do evento" value={event.title} onChange={(title) => setEvent({ ...event, title, slug: !event.slug || event.slug === makeSlug(event.title) ? makeSlug(title) : event.slug })} />
              <Field label="Endereço curto" value={event.slug} onChange={(slug) => setEvent({ ...event, slug: makeSlug(slug) })} />
              <Field label="Data" type="date" value={event.eventDate} onChange={(eventDate) => setEvent({ ...event, eventDate })} />
              <label className="block"><span className={labelClass}>Categoria</span><select value={event.categoryId} onChange={(input) => setEvent({ ...event, categoryId: input.target.value })} className={controlClass}>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="block"><span className={labelClass}>Situação</span><select value={event.status} onChange={(input) => setEvent({ ...event, status: input.target.value as "draft" | "published" })} className={controlClass}><option value="draft">Rascunho</option><option value="published">Ativo</option></select></label>
              <Field label="Atalho para o painel (opcional)" value={event.adminPath ?? ""} onChange={(adminPath) => setEvent({ ...event, adminPath: adminPath || null })} placeholder="/admin/open-andrade" />
            </div>
            <div className="mt-4"><LongField label="Descrição" value={event.description} onChange={(description) => setEvent({ ...event, description })} rows={4} placeholder="Informações principais do evento" /></div>
            <div className="mt-6 flex flex-wrap justify-between gap-3"><button type="button" className={secondaryButtonClass} onClick={() => { setView("list"); setEvent(null); }}>Voltar para eventos</button><button type="submit" className={buttonClass} disabled={busy}>{busy ? "Salvando…" : "Salvar evento"}</button></div>
          </form>
        )}
      </div>
    </main>
  );
}

