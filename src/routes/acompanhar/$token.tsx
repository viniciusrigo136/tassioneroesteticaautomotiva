import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { createElement, useState } from "react";
import { m } from "motion/react";
import { Ban, CalendarCheck, Check, ChevronLeft, ChevronRight, Hourglass, MessageCircle, RefreshCw, Sparkles, Wrench, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ExternalButton } from "@/components/ui/Button";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import type { AppointmentStatus, ServiceTracking } from "@/domain/types";
import { waLink } from "@/domain/whatsapp";
import { capFirst, fmtDateLong, fmtDateTime, fmtTime } from "@/lib/datetime";
import { fmtMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { photoUrl, STAGE_LABEL, trackingQuery } from "@/features/tracking/api";

export const Route = createFileRoute("/acompanhar/$token")({
  // Dados pessoais: só no navegador de quem tem o link, nunca indexado.
  ssr: false,
  head: () => ({ meta: [{ title: "Acompanhe seu serviço | Tassionero" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: TrackingPage,
});

const STEPS: { key: AppointmentStatus; label: string; icon: typeof Check }[] = [
  { key: "pending", label: "Pedido recebido", icon: Hourglass },
  { key: "confirmed", label: "Agendado", icon: CalendarCheck },
  { key: "in_progress", label: "Em andamento", icon: Wrench },
  { key: "completed", label: "Pronto", icon: Sparkles },
];

function headline(t: ServiceTracking): { title: string; text: string } {
  const when = `${capFirst(fmtDateLong(t.starts_at))}, às ${fmtTime(t.starts_at)}`;
  switch (t.status) {
    case "pending":
      return { title: "Recebemos seu pedido", text: `Horário reservado para ${when.toLowerCase()}. A Tassionero vai confirmar pelo WhatsApp.` };
    case "confirmed":
      return { title: "Serviço agendado", text: `${when}. Te esperamos!` };
    case "in_progress":
      return { title: "Seu carro está em atendimento", text: `Começamos o serviço. Previsão de término: ${fmtTime(t.ends_at)}.` };
    case "completed":
      return { title: "Pronto! Pode buscar seu carro", text: "O serviço foi concluído. Veja as fotos abaixo." };
    default:
      return { title: "Pedido cancelado", text: "Este pedido foi cancelado. Para remarcar, fale com a gente pelo WhatsApp." };
  }
}

function TrackingPage() {
  const { token } = Route.useParams();
  const q = useQuery(trackingQuery(token));

  return (
    <div className="min-h-dvh bg-carbon pb-28">
      <header className="flex items-center justify-between px-4 pt-5 pb-2">
        <Link to="/" className="text-[22px]" aria-label="Site da Tassionero">
          <Logo />
        </Link>
        {q.isFetching && !q.isPending ? <RefreshCw className="size-4 animate-spin text-steel-500" aria-label="Atualizando" /> : null}
      </header>
      <main className="mx-auto max-w-xl px-4">
        {q.isPending ? (
          <div className="space-y-4 pt-4">
            <Skeleton className="h-40 rounded-panel" />
            <Skeleton className="h-24 rounded-panel" />
            <Skeleton className="h-48 rounded-panel" />
          </div>
        ) : q.isError ? (
          <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <div className="mt-10 rounded-panel bg-graphite-800 p-6 text-center ring-1 ring-white/10">
            <p className="text-lg font-bold">Link não encontrado</p>
            <p className="mt-2 text-sm text-steel-400">Confira se o link está completo ou peça um novo pelo WhatsApp.</p>
          </div>
        ) : (
          <Tracking t={q.data} />
        )}
      </main>
    </div>
  );
}

function Tracking({ t }: { t: ServiceTracking }) {
  const h = headline(t);
  const closed = t.status === "cancelled" || t.status === "rejected";
  const current = STEPS.findIndex((s) => s.key === t.status);
  const reachedAt = (key: AppointmentStatus) => t.timeline.filter((x) => x.status === key).at(-1)?.at;
  const wa = waLink(t.whatsapp_phone, `Olá, Tassionero! Sou ${t.customer_first_name}, sobre o serviço ${t.public_code}.`);
  const due = t.amount === null ? null : Math.max(0, Number(t.amount) - Number(t.amount_paid));

  return (
    <div className="space-y-4 pt-3">
      <p className="text-sm text-steel-400">Olá, {t.customer_first_name}!</p>

      {/* Situação atual */}
      <m.section
        key={t.status}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "relative overflow-hidden rounded-panel p-5 ring-1",
          closed ? "bg-graphite-800 ring-white/10" : t.status === "completed" ? "bg-st-completed/10 ring-st-completed/40" : t.status === "in_progress" ? "bg-st-progress/10 ring-st-progress/40" : "bg-graphite-800 ring-white/10",
        )}
        aria-live="polite"
      >
        <div className="flex items-start gap-4">
          <span className={cn("relative grid size-12 shrink-0 place-items-center rounded-full", closed ? "bg-white/5 text-steel-400" : "bg-white/10 text-pearl")}>
            {createElement(closed ? Ban : (STEPS[Math.max(0, current)]?.icon ?? Hourglass), { className: "size-6" })}
            {t.status === "in_progress" ? <span className="absolute inset-0 animate-ping rounded-full bg-st-progress/30" aria-hidden /> : null}
          </span>
          <div>
            <h1 className="text-xl leading-tight font-extrabold">{h.title}</h1>
            <p className="mt-1 text-sm text-steel-300">{h.text}</p>
          </div>
        </div>
      </m.section>

      {/* Etapas */}
      {!closed ? (
        <ol className="rounded-panel bg-graphite-800 p-5 ring-1 ring-white/[0.06]" aria-label="Etapas do serviço">
          {STEPS.map((s, i) => {
            const done = i < current || (i === current && s.key === "completed");
            const active = i === current && s.key !== "completed";
            const at = reachedAt(s.key);
            return (
              <li key={s.key} className="relative flex gap-4 pb-5 last:pb-0">
                {i < STEPS.length - 1 ? <span className={cn("absolute top-8 left-[15px] h-[calc(100%-1.5rem)] w-0.5", i < current ? "bg-racing-500" : "bg-graphite-600")} aria-hidden /> : null}
                <span
                  className={cn(
                    "relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-2",
                    done ? "bg-racing-500 text-white ring-racing-500" : active ? "bg-carbon text-pearl ring-racing-500" : "bg-carbon text-steel-500 ring-graphite-600",
                  )}
                >
                  {done ? <Check className="size-4" strokeWidth={3} /> : <s.icon className="size-4" />}
                </span>
                <div className="pt-1">
                  <p className={cn("font-semibold", i > current && "text-steel-500")}>{s.label}</p>
                  {at && i <= current ? <p className="text-xs text-steel-500">{fmtDateTime(at)}</p> : null}
                  {active ? <p className="text-xs font-semibold text-racing-300">Etapa atual</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}

      {/* Fotos */}
      <Photos t={t} />

      {/* Resumo */}
      <section className="rounded-panel bg-graphite-800 p-5 ring-1 ring-white/[0.06]">
        <h2 className="font-bold">Seu serviço</h2>
        <dl className="mt-3 space-y-2.5 text-sm">
          <Row k="Veículo" v={t.vehicle} />
          <Row k="Serviço" v={t.services.join(" + ")} />
          <Row k="Data" v={`${capFirst(fmtDateLong(t.starts_at))}, ${fmtTime(t.starts_at)}`} />
          <Row k={t.is_final_amount ? "Valor" : "Valor de referência"} v={t.amount === null ? "A combinar" : fmtMoney(t.amount)} />
          <Row
            k="Pagamento"
            v={
              t.payment_status === "paid"
                ? "Pago ✓"
                : Number(t.amount_paid) > 0
                  ? `Recebido ${fmtMoney(t.amount_paid)}${due ? ` · falta ${fmtMoney(due)}` : ""}`
                  : t.payment_method === "pix"
                    ? "Pix (a pagar)"
                    : "Dinheiro, na entrega"
            }
          />
          <Row k="Código" v={t.public_code} />
        </dl>
      </section>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-steel-500">
        <RefreshCw className="size-3" aria-hidden /> Esta página se atualiza sozinha.
      </p>

      {wa ? (
        <div className="fixed inset-x-0 bottom-0 border-t border-white/10 bg-carbon/90 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md">
          <ExternalButton href={wa} size="lg" className="mx-auto w-full max-w-xl rounded-control bg-whatsapp text-carbon shadow-none hover:bg-whatsapp/90">
            <MessageCircle className="size-5" aria-hidden /> Falar com a Tassionero
          </ExternalButton>
        </div>
      ) : null}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-steel-400">{k}</dt>
      <dd className="text-right font-semibold">{v}</dd>
    </div>
  );
}

function Photos({ t }: { t: ServiceTracking }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!t.photos.length) {
    return t.status === "in_progress" || t.status === "completed" ? (
      <section className="rounded-panel border border-dashed border-graphite-600 p-5 text-center text-sm text-steel-400">As fotos do serviço aparecem aqui assim que forem enviadas.</section>
    ) : null;
  }
  const photo = open === null ? null : t.photos[open];
  return (
    <section aria-labelledby="fotos" className="space-y-3">
      <h2 id="fotos" className="font-bold">
        Fotos do serviço <span className="font-normal text-steel-500">({t.photos.length})</span>
      </h2>
      <ul className="grid grid-cols-2 gap-2">
        {t.photos.map((p, i) => (
          <li key={p.path}>
            <button type="button" onClick={() => setOpen(i)} className="relative block aspect-square w-full overflow-hidden rounded-control bg-graphite-800">
              <img src={photoUrl(p.path)} alt={p.caption || `Foto ${STAGE_LABEL[p.stage].toLowerCase()}`} loading="lazy" decoding="async" className="size-full object-cover" />
              <span className="absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-bold">{STAGE_LABEL[p.stage]}</span>
            </button>
          </li>
        ))}
      </ul>

      {photo && open !== null ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label="Foto ampliada">
          <div className="flex items-center justify-between p-3">
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{STAGE_LABEL[photo.stage]} · {open + 1}/{t.photos.length}</span>
            <button type="button" onClick={() => setOpen(null)} aria-label="Fechar" className="grid size-11 place-items-center rounded-full bg-white/10">
              <X className="size-5" />
            </button>
          </div>
          <div className="relative flex flex-1 items-center justify-center">
            <img src={photoUrl(photo.path)} alt={photo.caption || "Foto do serviço"} className="max-h-full max-w-full object-contain" />
            {open > 0 ? (
              <button type="button" onClick={() => setOpen(open - 1)} aria-label="Foto anterior" className="absolute left-2 grid size-12 place-items-center rounded-full bg-black/60">
                <ChevronLeft className="size-6" />
              </button>
            ) : null}
            {open < t.photos.length - 1 ? (
              <button type="button" onClick={() => setOpen(open + 1)} aria-label="Próxima foto" className="absolute right-2 grid size-12 place-items-center rounded-full bg-black/60">
                <ChevronRight className="size-6" />
              </button>
            ) : null}
          </div>
          {photo.caption ? <p className="p-4 text-center text-sm text-steel-200">{photo.caption}</p> : <div className="h-6" />}
        </div>
      ) : null}
    </section>
  );
}
