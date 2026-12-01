import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Check, Copy, ExternalLink, ImagePlus, Link2, Loader2, MessageCircle, Trash2 } from "lucide-react";
import { Button, ExternalButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Skeleton } from "@/components/ui/feedback";
import { errorMessage } from "@/domain/errors";
import type { Appointment, PhotoStage } from "@/domain/types";
import { msgStatusUpdate, waLink, type StatusMessageInput } from "@/domain/whatsapp";
import { cn } from "@/lib/cn";
import { photoOps, photosKey, photosQuery, photoUrl, STAGE_LABEL, trackingLink } from "@/features/tracking/api";
import { adminKeys } from "../api";

type ApptLike = Pick<Appointment, "id" | "tracking_token" | "customer_name_snapshot" | "customer_phone_snapshot" | "vehicle_snapshot" | "final_total" | "reference_total" | "amount_paid" | "status">;

function amountDue(a: ApptLike) {
  const v = a.final_total ?? a.reference_total;
  return v === null ? null : Math.max(0, Number(v) - Number(a.amount_paid));
}

/** Link do WhatsApp com o aviso certo para o status (o dono revisa e toca em enviar). */
export function notifyLink(a: ApptLike, status: StatusMessageInput["status"]): string | null {
  return waLink(
    a.customer_phone_snapshot,
    msgStatusUpdate({ status, customerName: a.customer_name_snapshot, vehicle: a.vehicle_snapshot, trackingUrl: trackingLink(a.tracking_token), amountDue: amountDue(a) }),
  );
}

const NOTIFY_TEXT: Record<StatusMessageInput["status"], { title: string; button: string }> = {
  in_progress: { title: "Serviço iniciado", button: "Avisar que começou" },
  completed: { title: "Serviço concluído", button: "Avisar que está pronto" },
  photos: { title: "Fotos enviadas", button: "Mandar as fotos pro cliente" },
  cancelled: { title: "Agendamento cancelado", button: "Avisar o cliente" },
  rejected: { title: "Pedido recusado", button: "Avisar o cliente" },
};

/**
 * Faixa que aparece logo depois de mudar o status: um toque abre o WhatsApp
 * com a mensagem pronta e o link de acompanhamento.
 */
export function NotifyBanner({ a, status, onDone }: { a: ApptLike; status: StatusMessageInput["status"]; onDone: () => void }) {
  const href = notifyLink(a, status);
  const t = NOTIFY_TEXT[status];
  return (
    <div className="rounded-control bg-ok/10 p-3 ring-1 ring-ok/30">
      <p className="flex items-center gap-2 text-sm font-bold text-ok">
        <Check className="size-4" aria-hidden /> {t.title}
      </p>
      <div className="mt-2 flex gap-2">
        {href ? (
          <ExternalButton href={href} onClick={onDone} className="h-12 flex-1 rounded-control bg-whatsapp text-carbon shadow-none hover:bg-whatsapp/90">
            <MessageCircle className="size-5" aria-hidden /> {t.button}
          </ExternalButton>
        ) : (
          <p className="flex-1 text-xs text-steel-400">Cliente sem WhatsApp cadastrado.</p>
        )}
        <Button variant="ghost" className="h-12" onClick={onDone} aria-label="Agora não">
          Agora não
        </Button>
      </div>
    </div>
  );
}

/** Link de acompanhamento: copiar, abrir ou mandar no WhatsApp. */
export function TrackingLinkCard({ a }: { a: ApptLike }) {
  const [copied, setCopied] = useState(false);
  const url = trackingLink(a.tracking_token);
  const first = a.customer_name_snapshot.split(" ")[0];
  const wa = waLink(a.customer_phone_snapshot, `Olá, ${first}! Acompanhe o serviço do seu carro por aqui, com status e fotos: ${url}`);
  return (
    <div className="space-y-3">
      <p className="text-sm text-steel-400">O cliente vê o andamento e as fotos neste link. A página se atualiza sozinha.</p>
      <div className="flex items-center gap-2 rounded-control bg-graphite-900 px-3 py-2.5 ring-1 ring-white/10">
        <Link2 className="size-4 shrink-0 text-steel-500" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-steel-300">{url}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-2">
        {wa ? (
          <ExternalButton href={wa} className="h-12 rounded-control bg-whatsapp text-carbon shadow-none hover:bg-whatsapp/90">
            <MessageCircle className="size-5" aria-hidden /> Enviar link
          </ExternalButton>
        ) : (
          <span />
        )}
        <Button
          variant="secondary"
          className="h-12"
          aria-label="Copiar link"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              toast.error("Não foi possível copiar. Segure o link para copiar.");
            }
          }}
        >
          {copied ? <Check className="size-5 text-ok" /> : <Copy className="size-5" />}
        </Button>
        <ExternalButton href={url} variant="secondary" className="h-12" aria-label="Abrir página do cliente">
          <ExternalLink className="size-5" />
        </ExternalButton>
      </div>
    </div>
  );
}

/**
 * Fotos do serviço: tirar com a câmera ou escolher da galeria, marcar etapa e apagar.
 * Ao terminar um envio, oferece mandar as fotos para o cliente.
 */
export function PhotoManager({ a, compact = false }: { a: ApptLike; compact?: boolean }) {
  const qc = useQueryClient();
  const photos = useQuery(photosQuery(a.id));
  const [stage, setStage] = useState<PhotoStage>(a.status === "completed" ? "after" : a.status === "in_progress" ? "during" : "before");
  const [sent, setSent] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 12);
    setProgress({ done: 0, total: list.length });
    let ok = 0;
    for (const f of list) {
      try {
        await photoOps.add(a.id, f, stage);
        ok += 1;
      } catch (e) {
        toast.error(errorMessage(e));
      }
      setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
    }
    setProgress(null);
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
    await qc.invalidateQueries({ queryKey: photosKey(a.id) });
    void qc.invalidateQueries({ queryKey: adminKeys.all });
    if (ok) {
      toast.success(ok === 1 ? "Foto enviada." : `${ok} fotos enviadas.`);
      setSent(true);
    }
  };

  const remove = useMutation({
    mutationFn: photoOps.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: photosKey(a.id) }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Etapa das próximas fotos" className="grid grid-cols-3 gap-1 rounded-control bg-graphite-900 p-1 ring-1 ring-white/10">
        {(Object.keys(STAGE_LABEL) as PhotoStage[]).map((s) => (
          <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} className={cn("h-10 rounded-[0.6rem] text-sm font-semibold", stage === s ? "bg-pearl text-carbon" : "text-steel-400")}>
            {STAGE_LABEL[s]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button className="h-12" disabled={!!progress} onClick={() => cameraRef.current?.click()}>
          {progress ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
          {progress ? `Enviando ${progress.done}/${progress.total}` : "Tirar foto"}
        </Button>
        <Button variant="secondary" className="h-12" disabled={!!progress} onClick={() => galleryRef.current?.click()}>
          <ImagePlus className="size-5" aria-hidden /> Da galeria
        </Button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => void upload(e.target.files)} />
      <input ref={galleryRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} onChange={(e) => void upload(e.target.files)} />

      {sent ? <NotifyBanner a={a} status="photos" onDone={() => setSent(false)} /> : null}

      {photos.isPending ? (
        <Skeleton className="h-24" />
      ) : photos.data?.length ? (
        <ul className={cn("grid gap-2", compact ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4")}>
          {photos.data.map((p) => (
            <li key={p.id} className="relative aspect-square overflow-hidden rounded-control bg-graphite-900">
              <img src={photoUrl(p.storage_path)} alt={`Foto ${STAGE_LABEL[p.stage].toLowerCase()}`} loading="lazy" className="size-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold">{STAGE_LABEL[p.stage]}</span>
              <button
                type="button"
                aria-label="Apagar foto"
                onClick={() => {
                  if (window.confirm("Apagar esta foto? Ela some do link do cliente.")) remove.mutate(p);
                }}
                className="absolute top-1 right-1 grid size-8 place-items-center rounded-full bg-black/70 text-steel-200"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-steel-500">Nenhuma foto ainda. As fotos aparecem no link do cliente.</p>
      )}
    </div>
  );
}

/** Folha com as fotos, aberta a partir da lista do dia. */
export function PhotoSheet({ a, onClose }: { a: ApptLike; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title={`Fotos · ${a.customer_name_snapshot.split(" ")[0]}`} description={a.vehicle_snapshot}>
      <PhotoManager a={a} compact />
    </Dialog>
  );
}
