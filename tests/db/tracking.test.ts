import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type pg from "pg";
import { asRole, book, bookingPayload, ids, local, newPool, nextWeekday, resetData } from "./helpers";

let pool: pg.Pool;
let S: Awaited<ReturnType<typeof ids>>;
const monday = nextWeekday(1);

beforeAll(async () => {
  pool = newPool();
  S = await ids(pool);
});
afterAll(async () => pool.end());
beforeEach(async () => resetData(pool));

async function newAppointment() {
  const code = await book(pool, bookingPayload({ name: "Maria Souza", service_ids: [S.service["lavagem-detalhada"]], vehicle_category_id: S.category.sedan, starts_at: local(monday, "08:00") }));
  const { rows } = await pool.query<{ id: string; tracking_token: string }>(`select id, tracking_token from public.appointments where public_code = $1`, [code]);
  return { code, ...rows[0] };
}

async function track(token: string) {
  const r = await asRole<{ t: Record<string, unknown> | null }>(pool, "anon", `select public.get_service_tracking($1) as t`, [token]);
  return r.rows[0].t;
}

describe("link de acompanhamento", () => {
  it("cada pedido ganha um token aleatório de 32 caracteres, diferente do código", async () => {
    const a = await newAppointment();
    const b = await newAppointment().catch(() => null);
    expect(a.tracking_token).toMatch(/^[0-9a-f]{32}$/);
    expect(a.tracking_token).not.toContain(a.code.replace("-", "").toLowerCase());
    if (b) expect(b.tracking_token).not.toBe(a.tracking_token);
  });

  it("visitante vê o status pelo token, só com o primeiro nome e sem telefone", async () => {
    const a = await newAppointment();
    const t = await track(a.tracking_token);
    expect(t).toMatchObject({ status: "pending", customer_first_name: "Maria", vehicle: "Sedan · Onix 2020" });
    expect(JSON.stringify(t)).not.toContain("Souza");
    const { rows } = await pool.query(`select customer_phone_snapshot from public.appointments where id = $1`, [a.id]);
    expect(JSON.stringify(t)).not.toContain(rows[0].customer_phone_snapshot);
  });

  it("token errado ou malformado não retorna nada", async () => {
    await newAppointment();
    expect(await track("0".repeat(32))).toBeNull();
    expect(await track("' or 1=1 --")).toBeNull();
    expect(await track("")).toBeNull();
  });

  it("linha do tempo acompanha as mudanças de status", async () => {
    const a = await newAppointment();
    await asRole(pool, "owner", `select public.owner_update_appointment_status($1, 'confirmed')`, [a.id]);
    await asRole(pool, "owner", `select public.owner_update_appointment_status($1, 'in_progress')`, [a.id]);
    const t = (await track(a.tracking_token)) as { status: string; timeline: { status: string }[] };
    expect(t.status).toBe("in_progress");
    expect(t.timeline.map((x) => x.status)).toEqual(["pending", "confirmed", "in_progress"]);
  });

  it("fotos do proprietário aparecem no link; visitante não lê a tabela de fotos", async () => {
    const a = await newAppointment();
    await asRole(pool, "owner", `insert into public.appointment_photos (appointment_id, storage_path, stage, caption) values ($1, $2, 'after', 'Pronto!')`, [
      a.id,
      `${a.id}/00000000-0000-4000-8000-0000000000aa.jpg`,
    ]);
    const t = (await track(a.tracking_token)) as { photos: { caption: string; stage: string }[] };
    expect(t.photos).toEqual([expect.objectContaining({ caption: "Pronto!", stage: "after" })]);
    await expect(asRole(pool, "anon", `select * from public.appointment_photos`)).rejects.toThrow(/permission denied/);
    const stranger = await asRole(pool, "stranger", `select * from public.appointment_photos`);
    expect(stranger.rows).toHaveLength(0);
  });

  it("caminho de foto fora do padrão é recusado", async () => {
    const a = await newAppointment();
    await expect(
      asRole(pool, "owner", `insert into public.appointment_photos (appointment_id, storage_path) values ($1, '../outro/arquivo.jpg')`, [a.id]),
    ).rejects.toThrow(/check/);
  });

  it("confirmação do pedido devolve o token para o cliente acompanhar", async () => {
    const a = await newAppointment();
    const r = await asRole<{ r: { tracking_token: string } }>(pool, "anon", `select public.get_public_appointment($1) as r`, [a.code]);
    expect(r.rows[0].r.tracking_token).toBe(a.tracking_token);
  });
});
