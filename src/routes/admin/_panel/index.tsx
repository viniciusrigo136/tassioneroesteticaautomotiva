import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarCheck, CheckCheck, ChevronRight, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { StatusChip } from "@/components/ui/StatusChip";
import { addDaysLocal, capFirst, fmtDate, fmtDateLong, fmtTime, localDateOf, todayLocal } from "@/lib/datetime";
import { fmtMoney } from "@/lib/money";
import { Card, Segmented } from "@/features/admin/components/AdminPage";
import { ColumnSeries, HBarList, IncomeExpenseChart } from "@/features/admin/components/charts";
import { PendingCard, TodayRow, type PendingOutcome } from "@/features/admin/components/today";
import { WeekGrid } from "@/features/admin/components/WeekGrid";
import { dashboardQuery, pendingQuery, rangeQuery, settingsQuery, type AppointmentRow } from "@/features/admin/api";
import { dayStartIso, PERIOD_OPTIONS, periodRange, type PeriodKey } from "@/features/admin/period";

export const Route = createFileRoute("/admin/_panel/")({ component: Home });

function greeting() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function Section({ title, count, action, children }: { title: string; count?: number; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          {title}
          {count ? <span className="rounded-full bg-st-pending px-2 text-sm text-carbon">{count}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Tela inicial do dono, pensada para o celular e para poucos minutos:
 * 1) responder pedidos, 2) tocar o dia, 3) ver os próximos, 4) números do mês.
 */
function Home() {
  const [now] = useState(() => Date.now());
  const today = todayLocal();
  const pending = useQuery(pendingQuery);
  const settings = useQuery(settingsQuery);
  const week = useQuery(rangeQuery(dayStartIso(today), dayStartIso(addDaysLocal(today, 7))));
  const [period, setPeriod] = useState<PeriodKey>("month");
  const monthRange = periodRange("month");
  const range = periodRange(period);
  const month = useQuery(dashboardQuery(monthRange.from, monthRange.to));
  const dash = useQuery(dashboardQuery(range.from, range.to));
  const staleHours = settings.data?.pending_alert_hours ?? 24;
  // Pedidos respondidos nesta visita ficam visíveis com o atalho para avisar o cliente.
  const [handled, setHandled] = useState<{ a: AppointmentRow; outcome: PendingOutcome }[]>([]);
  const onDone = (a: AppointmentRow, outcome: PendingOutcome) => setHandled((h) => [{ a, outcome }, ...h.filter((x) => x.a.id !== a.id)]);
  const openPending = (pending.data ?? []).filter((a) => !handled.some((h) => h.a.id === a.id));
  const m = month.data;
  const d = dash.data;

  const active = (week.data?.appointments ?? []).filter((a) => a.status !== "rejected" && a.status !== "cancelled" && a.status !== "pending");
  const todayList = active.filter((a) => localDateOf(a.starts_at) === today);
  const nextList = active.filter((a) => localDateOf(a.starts_at) > today).slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">{greeting()}!</h1>
          <p className="text-sm text-steel-400">{capFirst(fmtDateLong(new Date()))}</p>
        </div>
        <ButtonLink to="/admin/agenda" search={{ novo: true }} size="sm" className="h-11 rounded-full px-4">
          <Plus className="size-4" aria-hidden /> <span className="hidden sm:inline">Novo agendamento</span>
          <span className="sm:hidden">Novo</span>
        </ButtonLink>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* 1. Pedidos que esperam resposta */}
        <Section title="Responder pedidos" count={openPending.length}>
          {pending.isPending ? (
            <Skeleton className="h-48 rounded-panel" />
          ) : pending.isError ? (
            <ErrorState error={pending.error} onRetry={() => pending.refetch()} />
          ) : openPending.length === 0 && handled.length === 0 ? (
            <EmptyState title="Nenhum pedido esperando" icon={<CheckCheck className="size-5" />}>
              Pedidos novos do site aparecem aqui na hora.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {handled.map((h) => (
                <PendingCard key={h.a.id} a={h.a} settings={settings.data} staleHours={staleHours} now={now} done={h.outcome} onDone={onDone} />
              ))}
              {openPending.map((a) => (
                <PendingCard key={a.id} a={a} settings={settings.data} staleHours={staleHours} now={now} onDone={onDone} />
              ))}
            </div>
          )}
        </Section>

        {/* 2. O dia de hoje e os próximos */}
        <Section title="Hoje" action={<Link to="/admin/agenda" className="text-sm font-semibold text-steel-400">Agenda</Link>}>
          {week.isPending ? (
            <Skeleton className="h-40 rounded-panel" />
          ) : week.isError ? (
            <ErrorState error={week.error} onRetry={() => week.refetch()} />
          ) : todayList.length === 0 ? (
            <EmptyState title="Nenhum serviço marcado para hoje" icon={<CalendarCheck className="size-5" />} />
          ) : (
            <ul className="space-y-3">
              {todayList.map((a) => (
                <TodayRow key={a.id} a={a} />
              ))}
            </ul>
          )}

          {nextList.length ? (
            <div className="pt-4">
              <h3 className="mb-2 text-sm font-bold text-steel-300">Próximos dias</h3>
              <ul className="divide-y divide-white/5 overflow-hidden rounded-panel bg-graphite-800 ring-1 ring-white/[0.06]">
                {nextList.map((a) => (
                  <li key={a.id}>
                    <Link to="/admin/agendamentos/$id" params={{ id: a.id }} className="flex items-center gap-3 px-4 py-3 active:bg-white/5">
                      <span className="w-16 shrink-0">
                        <span className="block text-sm font-bold capitalize">{fmtDate(a.starts_at, "EEE dd/MM")}</span>
                        <span className="block text-xs text-steel-500">{fmtTime(a.starts_at)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{a.customer_name_snapshot}</span>
                        <span className="block truncate text-xs text-steel-500">{a.appointment_items.map((i) => i.service_name_snapshot).join(" + ")}</span>
                      </span>
                      <StatusChip status={a.status} className="hidden sm:inline-flex" />
                      <ChevronRight className="size-4 shrink-0 text-steel-500" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      </div>

      {/* 3. Dinheiro do mês, em três números */}
      <Section title="Este mês" action={<Link to="/admin/financeiro" className="text-sm font-semibold text-steel-400">Financeiro</Link>}>
        {m ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Money label="Recebido" value={m.income_paid} tone="text-ok" />
            <Money label="A receber" value={m.receivable} tone="text-warn" />
            <Money label="Resultado" value={Number(m.income_paid) - Number(m.expenses_paid)} hint={`despesas ${fmtMoney(m.expenses_paid)}`} />
          </div>
        ) : month.isError ? (
          <ErrorState error={month.error} onRetry={() => month.refetch()} />
        ) : (
          <Skeleton className="h-24 rounded-panel" />
        )}
        <p className="text-xs text-steel-500">Recebido = pagamentos registrados. Serviço agendado não conta como receita.</p>
      </Section>

      {/* 4. Visão completa: só no computador */}
      <div className="hidden space-y-5 lg:block">
        <Card title="Próximos 7 dias" actions={<Link to="/admin/agenda" className="text-xs font-semibold text-steel-400 hover:text-pearl">Abrir agenda</Link>}>
          {week.data ? (
            <WeekGrid weekStartDate={today} appointments={week.data.appointments.filter((a) => a.status !== "rejected" && a.status !== "cancelled")} blocks={week.data.blocks} />
          ) : (
            <Skeleton className="h-96" />
          )}
        </Card>
        <div className="flex justify-end">
          <Segmented label="Período dos gráficos" value={period} onChange={setPeriod} options={PERIOD_OPTIONS} />
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Card title="Receitas e despesas (12 meses)" className="lg:col-span-2">
            {d ? <IncomeExpenseChart data={d.monthly} /> : <Skeleton className="h-56" />}
          </Card>
          <Card title="Serviços mais realizados">
            {d ? <HBarList rows={d.top_services.map((s) => ({ label: s.name, value: Number(s.count) }))} empty="Nenhum serviço concluído no período." /> : <Skeleton className="h-40" />}
          </Card>
        </div>
        <Card title="Agendamentos por semana">
          {d ? <ColumnSeries rows={d.by_week.map((w) => ({ label: `${w.week.slice(8, 10)}/${w.week.slice(5, 7)}`, value: Number(w.count) }))} /> : <Skeleton className="h-40" />}
        </Card>
      </div>
    </div>
  );
}

function Money({ label, value, tone, hint }: { label: string; value: number; tone?: string; hint?: string }) {
  const n = Number(value);
  return (
    <div className="rounded-panel bg-graphite-800 p-3 ring-1 ring-white/[0.06] sm:p-5">
      <p className="text-xs text-steel-400 sm:text-sm">{label}</p>
      <p className={`mt-1 text-[15px] font-extrabold whitespace-nowrap tabular-nums sm:text-2xl ${tone ?? (n < 0 ? "text-danger" : "")}`}>{fmtMoney(n)}</p>
      {hint ? <p className="mt-0.5 truncate text-[11px] text-steel-500">{hint}</p> : null}
    </div>
  );
}
