/// <reference types="vite/client" />
import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import { Toaster } from "sonner";
import { MotionProvider } from "@/components/motion/MotionProvider";
import appCss from "@/styles.css?url";
import { isBackendConfigured } from "@/integrations/supabase/client";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0b0b0b" },
      { title: "Tassionero Estética Automotiva | União do Oeste/SC" },
      {
        name: "description",
        content:
          "Lavagem detalhada, higienização, polimento e vitrificação em União do Oeste/SC. Veja serviços e preços de referência e agende online.",
      },
      { property: "og:title", content: "Tassionero Estética Automotiva" },
      { property: "og:description", content: "Cuidado em cada detalhe. Agende online." },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "pt_BR" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,700;1,800;1,900&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <RootDocument>
      {isBackendConfigured ? null : <PreviewBanner />}
      <Outlet />
    </RootDocument>
  );
}

/** Modo prévia: sem .env.local o site abre com dados de exemplo e avisa no topo. */
function PreviewBanner() {
  return (
    <div
      role="status"
      title="Sem banco de dados conectado: dados de exemplo; envio de pedidos e painel desativados."
      className="pointer-events-none fixed bottom-[5.75rem] left-1/2 z-50 -translate-x-1/2 rounded-full bg-warn px-3 py-1 text-[11px] font-bold whitespace-nowrap text-carbon shadow-lg md:bottom-4"
    >
      Prévia · dados de exemplo
    </div>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        <MotionProvider>{children}</MotionProvider>
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{ classNames: { toast: "!bg-graphite-800 !text-pearl !ring-1 !ring-graphite-600 !font-sans" } }}
        />
        <Scripts />
      </body>
    </html>
  );
}
