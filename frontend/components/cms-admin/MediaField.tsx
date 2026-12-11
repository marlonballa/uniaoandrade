"use client";

import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";

type MediaFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  kind: "image" | "video";
  blobConfigured: boolean;
};

export default function MediaField({ label, value, onChange, kind, blobConfigured }: MediaFieldProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);

  async function uploadFile(file?: File) {
    if (!file) return;
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      const result = await upload(file.name, file, {
        access: "public",
        handleUploadUrl: "/api/admin/cms/upload",
        onUploadProgress: ({ percentage }) => setProgress(Math.round(percentage)),
      });
      onChange(result.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Não foi possível enviar este arquivo.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <label className="block font-sans text-sm font-semibold text-ink">{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          inputMode="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={kind === "image" ? "https://... ou /imagens/..." : "Link direto .mp4 ou vídeo do YouTube"}
          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-2.5 font-sans text-sm text-ink outline-none focus:border-navy-light focus:ring-2 focus:ring-navy-light/15"
        />
        <input
          ref={fileRef}
          type="file"
          accept={kind === "image" ? "image/jpeg,image/png,image/webp,image/gif,image/avif" : "video/mp4,video/webm,video/quicktime"}
          className="sr-only"
          onChange={(event) => void uploadFile(event.currentTarget.files?.[0])}
        />
        <button
          type="button"
          disabled={!blobConfigured || busy}
          onClick={() => fileRef.current?.click()}
          className="shrink-0 rounded-lg border border-line bg-white px-4 py-2.5 font-sans text-sm font-semibold text-ink transition hover:border-navy-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? `Enviando ${progress}%` : "Enviar arquivo"}
        </button>
      </div>
      <p className="font-sans text-xs leading-relaxed text-muted">
        {kind === "image" ? "Para compartilhar várias fotos do Google Fotos, use o bloco “Álbum Google Fotos” no conteúdo." : "Aceita arquivo de vídeo, link direto ou link de um vídeo do YouTube."}
      </p>
      {!blobConfigured && <p className="font-sans text-xs leading-relaxed text-muted">O armazenamento de arquivos ainda não foi conectado. Você pode usar um link de mídia enquanto isso.</p>}
      {error && <p role="alert" className="font-sans text-xs text-red-deep">{error}</p>}
      {value && <p className="break-all font-sans text-xs text-muted">Mídia selecionada: {value}</p>}
    </div>
  );
}
