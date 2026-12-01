import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Banknote, Camera, Check, ChevronRight, CreditCard, MessageCircle, Play, QrCode, X } from "lucide-react";
import { Button, ExternalButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/fields";
import { StatusChip } from "@/components/ui/StatusChip";
import { errorMessage } from "@/domain/errors";
import type { BusinessSettings, MoneyMethod } from "@/domain/types";
import { msgOwnerConfirmation, waLink } from "@/domain/whatsapp";
import { capFirst, fmtDateLong, fmtDuration, fmtSince, fmtTime } from "@/lib/datetime";
import { fmtMoney, parseMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { adminKeys, ownerOps, type AppointmentRow } from "../api";
import { trackingLink } from "@/features/tracking/api";
import { NotifyBanner, PhotoSheet } from "./tracking";

const minutes = (a: AppointmentRow) => Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);
const target = (a: AppointmentRow) => (a.final_total ?? a.reference_total) === null ? null : Number(a.final_total ?? a.reference_total);

function confirmationMessage(a: AppointmentRow, settings?: BusinessSettings) {
  return msgOwnerConfirmation({
    customerName: a.customer_name_snapshot,
    services: a.appointment_items.map((i) => i.service_name_snapshot),
    vehicle: a.vehicle_snapshot,
    startsAt: a.starts_at,
    durationMinutes: minutes(a),
    finalTotal: a.final_total === null ? null : Number(a.final_total),
    referenceTotal: a.reference_total === null ? null : Number(a.reference_total),
    paymentMethod: a.payment_method,
    pix: settings ? { key: settings.pix_key, holderName: settings.pix_holder_name } : null,
    code: a.public_code,
    trackingUrl: trackingLink(a.tracking_token),
  });
}

/**
 * Pedido pendente em formato de cartão: tudo que o dono precisa para decidir
 * e responder em dois toques. Depois de confirmar, oferece a mensagem pronta no WhatsApp.
 */
export type PendingOutcome = "confirmed" | "rejected";

export function PendingCard({ a, settings, staleHours, now, done = null, onDone }: { a: AppointmentRow; settings?: BusinessSettings; staleHours: number; now: number; done?: PendingOutcome | null; onDone: (a: AppointmentRow, outcome: PendingOutcome) => void }) {
  const qc = useQueryClient();
  const [askReject, setAskReject] = useState(false);
  const m = useMutation({
    mutationFn: (to: "confirmed" | "rejected") => ownerOps.setStatus(a.id, to, to === "confirmed" ? "Confirmado pelo início do painel" : "Recusado pelo início do painel"),
    onSuccess: (_d, to) => {
      // O pai guarda o resultado: o pedido sai da lista de pendentes, mas o atalho do WhatsApp continua na tela.
      onDone(a, to);
      setAskReject(false);
      void qc.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const stale = now - new Date(a.created_at).getTime() > staleHours * 3600_000;
  const value = target(a);
  const first = a.customer_name_snapshot.split(" ")[0];

  if (done === "confirmed") {
    const wa = waLink(a.customer_phone_snapshot, confirmationMessage(a, settings));
    return (
      <div className="rounded-panel bg-ok/10 p-4 ring-1 ring-ok/30">
        <p className="flex items-center gap-2 font-bold text-ok"><Check className="size-5" aria-hidden /> Pedido de {first} confirmado</p>
        <p className="mt-1 text-sm text-steel-300">Agora avise pelo WhatsApp. A mensagem já está pronta; é só revisar e enviar.</p>
        {wa ? (
          <ExternalButton href={wa} size="lg" className="mt-3 w-full rounded-control bg-whatsapp text-carbon shadow-none hover:bg-whatsapp/90">
            <MessageCircle className="size-5" aria-hidden /> Enviar confirmação
          </ExternalButton>
        ) : null}
      </div>
    );
  }
  if (done === "rejected") {
    const wa = waLink(a.customer_phone_snapshot, `Olá, ${first}! Aqui é da Tassionero. Infelizmente não conseguiremos atender no horário solicitado (${a.public_code}). Podemos combinar outro dia?`);
    return (
      <div className="rounded-panel bg-graphite-800 p-4 ring-1 ring-white/10">
        <p className="font-bold text-steel-300">Pedido de {first} recusado. Horário liberado.</p>
        {wa ? (
          <ExternalButton href={wa} variant="secondary" className="mt-3 w-full">
            <MessageCircle className="size-4" aria-hidden /> Avisar no WhatsApp
          </ExternalButton>
        ) : null}
      </div>
    );
  }

  return (
    <article className="rounded-panel bg-graphite-800 p-4 ring-1 ring-st-pending/30">
      <Link to="/admin/agendamentos/$id" params={{ id: a.id }} className="block">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold">{a.customer_name_snapshot}</p>
            <p className="text-sm text-steel-400">{a.vehicle_snapshot}</p>
          </div>
          <ChevronRight className="mt-1 size-5 shrink-0 text-steel-500" aria-hidden />
        </div>
        <p className="mt-3 text-base font-semibold">{capFirst(fmtDateLong(a.starts_at))} · {fmtTime(a.starts_at)}</p>
        <p className="text-sm text-steel-300">{a.appointment_items.map((i) => i.service_name_snapshot).join(" + ")} · {fmtDuration(minutes(a))}</p>
        <p className="mt-1 text-sm">
          <span className="font-semibold">{value === null ? "Valor a combinar" : fmtMoney(value)}</span>
          <span className="text-steel-400"> · {a.payment_method === "pix" ? "Pix" : "Dinheiro"}</span>
        </p>
        <p className={cn("mt-1 text-xs", stale ? "font-semibold text-warn" : "text-steel-500")}>Pedido {fmtSince(a.created_at, now)}{stale ? " · esperando há bastante tempo" : ""}</p>
      </Link>
      <div className="mt-4 grid grid-cols-[auto_1fr_1.4fr] gap-2">
        <a
          href={waLink(a.customer_phone_snapshot, `Olá, ${first}! Aqui é da Tassionero sobre seu pedido ${a.public_code}.`) ?? undefined}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Conversar com ${first} no WhatsApp`}
          className="grid size-12 place-items-center rounded-control bg-whatsapp/15 text-whatsapp ring-1 ring-whatsapp/30"
        >
          <MessageCircle className="size-5" />
        </a>
        <Button variant="danger" className="h-12" disabled={m.isPending} onClick={() => setAskReject(true)}>Recusar</Button>
        <Button className="h-12" loading={m.isPending && m.variables === "confirmed"} onClick={() => m.mutate("confirmed")}>
          <Check className="size-5" aria-hidden /> Confirmar
        </Button>
      </div>
      <Dialog
        open={askReject}
        onClose={() => setAskReject(false)}
        size="sm"
        title={`Recusar o pedido de ${first}?`}
        description="O horário volta a ficar livre no site."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAskReject(false)}>Voltar</Button>
            <Button variant="danger" loading={m.isPending} onClick={() => m.mutate("rejected")}><X className="size-4" aria-hidden /> Recusar pedido</Button>
          </>
        }
      >
        <p className="text-sm text-steel-300">{capFirst(fmtDateLong(a.starts_at))}, {fmtTime(a.starts_at)} · {a.appointment_items.map((i) => i.service_name_snapshot).join(" + ")}</p>
      </Dialog>
    </article>
  );
}

/** Linha do dia com a PRÓXIMA ação já no botão (iniciar → concluir → receber). */
export function TodayRow({ a }: { a: AppointmentRow }) {
  const qc = useQueryClient();
  const [payOpen, setPayOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [notify, setNotify] = useState<"in_progress" | "completed" | null>(null);
  const step = useMutation({
    mutationFn: (to: "in_progress" | "completed") => ownerOps.setStatus(a.id, to, ""),
    onSuccess: (_d, to) => {
      setNotify(to);
      void qc.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const value = target(a);
  const due = value === null ? null : Math.max(0, value - Number(a.amount_paid));
  const needsPayment = a.status === "completed" && a.payment_status !== "paid" && a.payment_status !== "refunded";

  let action: React.ReactNode = null;
  if (a.status === "confirmed") {
    action = <Button className="h-11 w-full sm:w-auto" loading={step.isPending} onClick={() => step.mutate("in_progress")}><Play className="size-4" aria-hidden /> Iniciar</Button>;
  } else if (a.status === "in_progress") {
    action = <Button className="h-11 w-full sm:w-auto" loading={step.isPending} onClick={() => step.mutate("completed")}><Check className="size-4" aria-hidden /> Concluir</Button>;
  } else if (needsPayment) {
    action = <Button className="h-11 w-full bg-ok text-carbon shadow-none hover:bg-ok/90 sm:w-auto" onClick={() => setPayOpen(true)}><Banknote className="size-4" aria-hidden /> Receber {due ? fmtMoney(due) : ""}</Button>;
  }

  return (
    <li className="rounded-panel bg-graphite-800 p-4 ring-1 ring-white/[0.06]">
      <div className="flex items-start gap-3">
        <div className="w-14 shrink-0 text-center">
          <p className="text-lg font-extrabold tabular-nums">{fmtTime(a.starts_at)}</p>
          <p className="text-xs text-steel-500">até {fmtTime(a.ends_at)}</p>
        </div>
        <Link to="/admin/agendamentos/$id" params={{ id: a.id }} className="min-w-0 flex-1">
          <p className="truncate font-bold">{a.customer_name_snapshot}</p>
          <p className="truncate text-sm text-steel-400">{a.appointment_items.map((i) => i.service_name_snapshot).join(" + ")}</p>
          <p className="truncate text-xs text-steel-500">{a.vehicle_snapshot}</p>
          <div className="mt-2"><StatusChip status={a.status} /></div>
        </Link>
      </div>
      {notify ? (
        <div className="mt-3">
          <NotifyBanner a={a} status={notify} onDone={() => setNotify(null)} />
        </div>
      ) : null}
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        {action ?? <span />}
        <Button variant="secondary" className="h-11" onClick={() => setPhotosOpen(true)} aria-label="Fotos do serviço">
          <Camera className="size-5" aria-hidden /> <span className="hidden sm:inline">Fotos</span>
        </Button>
      </div>
      {a.status === "completed" && a.payment_status === "paid" ? <p className="mt-2 text-xs font-semibold text-ok">Pago ✓</p> : null}
      {photosOpen ? <PhotoSheet a={a} onClose={() => setPhotosOpen(false)} /> : null}
      {payOpen ? <QuickPayDialog a={a} suggested={due} onClose={() => setPayOpen(false)} /> : null}
    </li>
  );
}

/** Recebimento em um toque: valor sugerido + forma de pagamento. */
export function QuickPayDialog({ a, suggested, onClose }: { a: AppointmentRow; suggested: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(suggested ? suggested.toFixed(2).replace(".", ",") : "");
  const [method, setMethod] = useState<MoneyMethod>(a.payment_method);
  const m = useMutation({
    mutationFn: () => {
      const v = parseMoney(amount);
      if (!v) throw new Error("invalid_amount");
      return ownerOps.registerPayment(a.id, v, method, new Date().toISOString(), "");
    },
    onSuccess: () => {
      toast.success("Pagamento registrado.");
      void qc.invalidateQueries({ queryKey: adminKeys.all });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const methods: { v: MoneyMethod; label: string; icon: typeof QrCode }[] = [
    { v: "pix", label: "Pix", icon: QrCode },
    { v: "cash", label: "Dinheiro", icon: Banknote },
    { v: "card", label: "Cartão", icon: CreditCard },
  ];
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Receber de ${a.customer_name_snapshot.split(" ")[0]}`}
      description="Registre só o que você realmente recebeu."
      footer={<Button size="lg" className="w-full rounded-control" loading={m.isPending} onClick={() => m.mutate()}>Registrar recebimento</Button>}
    >
      <label htmlFor="qp-amount" className="label">Valor recebido (R$)</label>
      <Input id="qp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 text-2xl font-bold" />
      <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Forma de pagamento">
        {methods.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={method === o.v}
            onClick={() => setMethod(o.v)}
            className={cn("flex flex-col items-center gap-1.5 rounded-control py-3 text-sm font-semibold ring-1", method === o.v ? "bg-racing-500/15 ring-racing-500" : "ring-white/15")}
          >
            <o.icon className="size-5" aria-hidden /> {o.label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
