/**
 * MODO PRÉVIA — usado só quando o backend NÃO está configurado (sem .env.local).
 * Permite ver o site sem banco de dados. Os dados abaixo espelham os dados de
 * referência da migração 20261128000005 e NUNCA são usados com o banco conectado.
 * O site mostra uma faixa "Prévia" e o envio de pedidos fica desativado.
 */
import type { PublicBusinessInfo, ServiceQuote, ServiceWithPrices, VehicleCategory } from "@/domain/types";
import { addDaysLocal, localToIso, todayLocal, weekdayOf } from "@/lib/datetime";

const now = "2026-11-28T00:00:00Z";

export const demoCategories: VehicleCategory[] = [
  ["hatch", "Hatch / compacto", "Gol, Onix, HB20, Argo, Polo…", false],
  ["sedan", "Sedan", "Virtus, Cruze, Corolla, Civic…", false],
  ["suv", "SUV", "T-Cross, Creta, Compass, Tracker…", false],
  ["picape", "Picape", "Strada, Toro, Hilux, S10…", false],
  ["outros", "Outros", "Vans, utilitários, motos e casos especiais", true],
].map(([slug, name, description, quote], i) => ({
  id: `demo-cat-${slug}`,
  slug: slug as string,
  name: name as string,
  description: description as string,
  is_quote_only: quote as boolean,
  is_active: true,
  sort_order: i + 1,
  created_at: now,
  updated_at: now,
}));

type Row = [slug: string, name: string, summary: string, description: string, category: string, minutes: number, mode: ServiceWithPrices["pricing_mode"], base: number | null, booking: ServiceWithPrices["booking_mode"], featured: boolean, prices: number[] | null];

const rows: Row[] = [
  ["lavagem-simples", "Lavagem simples", "Lavagem externa cuidadosa e aspiração interna.", "Pré-lavagem com espuma, lavagem técnica com luva de microfibra, limpeza de rodas e caixas, secagem sem riscos e aspiração do interior.", "Lavagem", 40, "vehicle_category", null, "online", true, [50, 55, 65, 70]],
  ["lavagem-detalhada", "Lavagem detalhada", "Lavagem completa por dentro e por fora, com acabamento.", "Tudo da lavagem simples, mais limpeza de painel, portas, vidros por dentro, frisos, borrachas e pneus com acabamento.", "Lavagem", 90, "vehicle_category", null, "online", true, [90, 100, 120, 130]],
  ["limpeza-de-motor", "Limpeza de motor", "Desengraxe e proteção do cofre do motor.", "Limpeza com produtos específicos, proteção das partes elétricas e aplicação de revitalizador nos plásticos do cofre.", "Lavagem", 45, "fixed", 80, "online", false, null],
  ["higienizacao-interna", "Higienização interna completa", "Bancos, carpetes, teto e forros limpos a fundo.", "Extração em bancos e carpetes, limpeza de teto e forros, eliminação de odores e higienização de dutos. O valor final pode variar conforme o estado do interior.", "Interior", 240, "mixed", null, "online", true, [280, 300, 350, 380]],
  ["hidratacao-de-couro", "Hidratação de couro", "Limpeza e hidratação dos bancos de couro.", "Limpeza com produto de pH neutro e hidratação que devolve maciez e protege contra ressecamento e rachaduras.", "Interior", 120, "mixed", null, "online", false, [200, 220, 250, 280]],
  ["polimento-de-farois", "Polimento de faróis", "Faróis transparentes de novo, com proteção UV.", "Lixamento e polimento do par de faróis amarelados ou opacos, finalizado com proteção contra raios UV.", "Pintura", 60, "fixed", 120, "online", false, null],
  ["polimento-tecnico", "Polimento técnico", "Remove riscos leves e devolve o brilho da pintura.", "Descontaminação da pintura, polimento de corte e refino para remover marcas de lavagem, riscos leves e oxidação. O valor final depende da avaliação da pintura.", "Pintura", 300, "mixed", null, "online", true, [400, 450, 550, 600]],
  ["vitrificacao", "Vitrificação de pintura", "Proteção cerâmica com brilho intenso e duradouro.", "Polimento de preparação e aplicação de revestimento cerâmico que protege a pintura contra sol, chuva ácida e sujeira. Serviço longo: confira a disponibilidade pelo WhatsApp.", "Proteção", 480, "mixed", null, "whatsapp", true, [1000, 1200, 1400, 1600]],
];

export const demoServices: ServiceWithPrices[] = rows.map(([slug, name, summary, description, category, minutes, mode, base, booking, featured, prices], i) => ({
  id: `demo-svc-${slug}`,
  slug,
  name,
  summary,
  description,
  category,
  duration_minutes: minutes,
  pricing_mode: mode,
  base_price: base,
  booking_mode: booking,
  cover_image_path: null,
  is_active: true,
  is_featured: featured,
  is_demo: true,
  sort_order: i + 1,
  internal_notes: "",
  created_at: now,
  updated_at: now,
  service_category_prices: (prices ?? []).map((price, j) => ({
    id: `demo-price-${slug}-${j}`,
    service_id: `demo-svc-${slug}`,
    vehicle_category_id: demoCategories[j]?.id ?? "",
    price,
  })),
}));

export function demoBusinessInfo(): PublicBusinessInfo {
  return {
    business_name: "Tassionero Estética Automotiva",
    tagline: "Cuidado em cada detalhe",
    public_description: "Estética automotiva em União do Oeste/SC: lavagem detalhada, higienização, polimento e proteção de pintura com cuidado em cada detalhe.",
    whatsapp_phone: "",
    address: "",
    city: "União do Oeste/SC",
    map_url: "",
    instagram_url: "",
    facebook_url: "",
    tiktok_url: "",
    payment_instructions: "",
    booking_policy: "Sua solicitação fica reservada até a nossa confirmação pelo WhatsApp.",
    timezone: "America/Sao_Paulo",
    slot_interval_minutes: 15,
    min_advance_minutes: 120,
    max_advance_days: 60,
    today: todayLocal(),
    hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      is_open: weekday !== 0,
      opens_at: weekday === 0 ? null : "08:00",
      closes_at: weekday === 0 ? null : weekday === 6 ? "12:00" : "18:00",
    })),
  };
}

/** Prévia do resumo (só exibição; com banco conectado o cálculo é do servidor). */
export function demoQuote(serviceIds: string[], categoryId: string): ServiceQuote {
  const cat = demoCategories.find((c) => c.id === categoryId);
  const items = demoServices
    .filter((s) => serviceIds.includes(s.id))
    .map((s) => {
      const catPrice = s.service_category_prices.find((p) => p.vehicle_category_id === categoryId)?.price ?? null;
      const ref = cat?.is_quote_only ? null : s.pricing_mode === "fixed" ? s.base_price : catPrice;
      return { service_id: s.id, name: s.name, duration_minutes: s.duration_minutes, pricing_mode: s.pricing_mode, reference_price: ref === null ? null : Number(ref) };
    });
  const hasQuote = items.some((i) => i.reference_price === null);
  return {
    duration_minutes: items.reduce((a, i) => a + i.duration_minutes, 0),
    reference_total: hasQuote ? null : items.reduce((a, i) => a + (i.reference_price ?? 0), 0),
    has_quote_items: hasQuote,
    is_estimate: hasQuote || items.some((i) => i.pricing_mode === "mixed"),
    items,
  };
}

/** Horários ilustrativos da prévia (agenda vazia). Não representam disponibilidade real. */
export function demoSlots(date: string, serviceIds: string[]): { starts_at: string; ends_at: string }[] {
  const wd = weekdayOf(date);
  if (wd === 0 || date < todayLocal() || date > addDaysLocal(todayLocal(), 60)) return [];
  const duration = demoServices.filter((s) => serviceIds.includes(s.id)).reduce((a, s) => a + s.duration_minutes, 0);
  const close = wd === 6 ? 12 * 60 : 18 * 60;
  const out: { starts_at: string; ends_at: string }[] = [];
  for (let m = 8 * 60; m + duration <= close; m += 30) {
    const t = (x: number) => `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
    out.push({ starts_at: localToIso(date, t(m)), ends_at: localToIso(date, t(m + duration)) });
  }
  return out;
}
