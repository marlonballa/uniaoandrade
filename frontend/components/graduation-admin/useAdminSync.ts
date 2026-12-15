"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readAdminClientId } from "@/lib/graduation/admin-identity";
import { syncAdminGraduation, type AdminPresenceEntry } from "@/lib/graduation/api-client";
import type { GraduationCurriculum } from "@/lib/graduation/types";

const INTERVAL_MS = 15_000;

type UseAdminSyncOptions = {
  enabled: boolean;
  name: string;
  /** Item aberto no painel e se há mudanças ainda não salvas nele. */
  itemId: string | null;
  editing: boolean;
  /** Não aplica conteúdo remoto enquanto um salvamento desta tela está em andamento. */
  isBusy: () => boolean;
  onRemoteCurriculum: (curriculum: GraduationCurriculum, blobConfigured: boolean | undefined) => void;
};

/**
 * Avisa o servidor a cada ~15 s que o Construtor está aberto (só com a aba visível),
 * recebe quem mais está online e baixa o conteúdo quando a revisão muda.
 */
export function useAdminSync({ enabled, name, itemId, editing, isBusy, onRemoteCurriculum }: UseAdminSyncOptions) {
  const [presence, setPresence] = useState<AdminPresenceEntry[]>([]);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  // Só existe no navegador; nada na tela depende dele antes do primeiro aviso.
  const [clientId] = useState(() => readAdminClientId());
  const revisionRef = useRef<number | null>(null);
  const stateRef = useRef({ name, itemId, editing, isBusy, onRemoteCurriculum });
  const inFlightRef = useRef(false);

  useEffect(() => {
    stateRef.current = { name, itemId, editing, isBusy, onRemoteCurriculum };
  });

  /** Revisão que esta tela já tem (depois de salvar algo aqui). */
  const setKnownRevision = useCallback((revision: number | undefined) => {
    if (typeof revision === "number") revisionRef.current = revision;
  }, []);

  const tick = useCallback(async () => {
    if (!clientId || inFlightRef.current) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    inFlightRef.current = true;
    try {
      const current = stateRef.current;
      const result = await syncAdminGraduation({
        clientId,
        name: current.name,
        itemId: current.itemId,
        editing: current.editing,
        revision: revisionRef.current,
      });
      setPresence(result.presence);
      setLastSyncAt(Date.now());
      if (result.curriculum && !stateRef.current.isBusy()) {
        revisionRef.current = result.revision;
        stateRef.current.onRemoteCurriculum(result.curriculum, result.blobConfigured);
      } else if (!result.curriculum) {
        revisionRef.current = result.revision;
      }
    } catch {
      // Sincronizar é um extra: sem rede ou sem banco, a tela segue funcionando.
    } finally {
      inFlightRef.current = false;
    }
  }, [clientId]);

  useEffect(() => {
    if (!enabled || !clientId) return;
    void tick();
    const interval = setInterval(() => void tick(), INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, clientId, tick]);

  // Trocar de item ou começar a editar avisa os outros sem esperar o próximo ciclo.
  useEffect(() => {
    if (!enabled || !clientId) return;
    const timer = setTimeout(() => void tick(), 600);
    return () => clearTimeout(timer);
  }, [enabled, clientId, itemId, editing, name, tick]);

  const others = presence.filter((entry) => entry.clientId !== clientId);
  return { presence, others, clientId, lastSyncAt, setKnownRevision };
}
