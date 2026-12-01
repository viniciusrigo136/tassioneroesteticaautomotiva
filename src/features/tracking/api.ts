import { queryOptions } from "@tanstack/react-query";
import { isBackendConfigured, supabase } from "@/integrations/supabase/client";
import type { AppointmentPhoto, PhotoStage, ServiceTracking } from "@/domain/types";
import { compressImage } from "@/lib/image";

export const PHOTO_BUCKET = "service-photos";

export function photoUrl(path: string): string {
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Link que o dono envia ao cliente. Usa o endereço do próprio site aberto (local ou publicado). */
export function trackingLink(token: string): string {
  // Prefere o endereço oficial (VITE_SITE_URL) para o link funcionar mesmo se o painel foi aberto por outro endereço.
  const configured = ((import.meta.env.VITE_SITE_URL as string | undefined) ?? "").replace(/\/$/, "");
  const origin = configured || (typeof window !== "undefined" ? window.location.origin : "");
  return `${origin}/acompanhar/${token}`;
}

/** Página do cliente: atualiza sozinha enquanto está aberta. */
export function trackingQuery(token: string) {
  return queryOptions({
    queryKey: ["tracking", token],
    queryFn: async (): Promise<ServiceTracking | null> => {
      if (!isBackendConfigured) return null;
      const { data, error } = await supabase.rpc("get_service_tracking", { p_token: token });
      if (error) throw error;
      return (data as unknown as ServiceTracking | null) ?? null;
    },
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
  });
}

export const photosKey = (appointmentId: string) => ["admin", "photos", appointmentId] as const;

export function photosQuery(appointmentId: string) {
  return queryOptions({
    queryKey: photosKey(appointmentId),
    queryFn: async (): Promise<AppointmentPhoto[]> => {
      const { data, error } = await supabase.from("appointment_photos").select("*").eq("appointment_id", appointmentId).order("created_at");
      if (error) throw error;
      return data;
    },
  });
}

export const photoOps = {
  /** Comprime no aparelho, envia ao Storage e registra a foto no pedido. */
  add: async (appointmentId: string, file: File, stage: PhotoStage, caption = "") => {
    const blob = await compressImage(file);
    const path = `${appointmentId}/${crypto.randomUUID()}.jpg`;
    const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
    if (up.error) throw up.error;
    const { error } = await supabase.from("appointment_photos").insert({ appointment_id: appointmentId, storage_path: path, stage, caption });
    if (error) {
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
      throw error;
    }
  },
  remove: async (photo: AppointmentPhoto) => {
    const { error } = await supabase.from("appointment_photos").delete().eq("id", photo.id);
    if (error) throw error;
    await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
  },
  setStage: async (id: string, stage: PhotoStage) => {
    const { error } = await supabase.from("appointment_photos").update({ stage }).eq("id", id);
    if (error) throw error;
  },
};

export const STAGE_LABEL: Record<PhotoStage, string> = { before: "Antes", during: "Durante", after: "Depois" };
