import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { businessInfoQuery } from "@/features/catalog/queries";
import { msgGeneralContact, waLink } from "@/domain/whatsapp";

export const Route = createFileRoute("/_site/privacidade")({
  head: () => ({ meta: [{ title: "Política de privacidade | Tassionero Estética Automotiva" }] }),
  component: PrivacyPage,
});

/**
 * Política de privacidade (LGPD) com o que o sistema realmente coleta.
 * Revisar com o proprietário; incluir razão social/CNPJ quando informados.
 */
function PrivacyPage() {
  const { data: info } = useSuspenseQuery(businessInfoQuery);
  const wa = waLink(info.whatsapp_phone, msgGeneralContact());
  return (
    <>
      <PageHeader title="Política de privacidade">Como a {info.business_name} usa os seus dados. Atualizada em 1º de dezembro de 2026.</PageHeader>
      <article className="mx-auto max-w-2xl space-y-8 px-4 py-12 text-[15px] leading-relaxed text-steel-300 sm:px-6 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-pearl">
        <section>
          <h2>Quais dados coletamos</h2>
          <p>Quando você agenda um serviço, guardamos seu nome, seu número de WhatsApp, a categoria e o modelo do veículo, os serviços escolhidos, a data e o horário, a forma de pagamento e as observações que você escrever. Durante o serviço, podemos tirar fotos do veículo para você acompanhar o trabalho. Não pedimos CPF, endereço nem placa.</p>
        </section>
        <section>
          <h2>Para que usamos</h2>
          <p>Usamos esses dados para organizar a agenda, confirmar o atendimento pelo WhatsApp, combinar o valor, registrar pagamentos e mostrar o andamento do serviço no seu link de acompanhamento. Não vendemos nem usamos seus dados para propaganda de terceiros.</p>
        </section>
        <section>
          <h2>Quem tem acesso</h2>
          <p>Somente a {info.business_name}. Os dados ficam guardados em serviços de hospedagem contratados para funcionar o site (banco de dados e servidor), que não usam essas informações para outros fins. O link de acompanhamento é individual: quem tiver o link consegue ver o status e as fotos daquele serviço, então compartilhe apenas com quem você quiser.</p>
        </section>
        <section>
          <h2>Por quanto tempo</h2>
          <p>Guardamos o histórico de atendimentos e pagamentos enquanto for necessário para a prestação do serviço e para obrigações legais e contábeis. Você pode pedir a exclusão dos dados que não precisem ser mantidos por lei.</p>
        </section>
        <section>
          <h2>Seus direitos</h2>
          <p>Você pode pedir para ver, corrigir ou apagar seus dados, e tirar dúvidas sobre esta política, falando com a gente{wa ? " pelo WhatsApp" : ""}.</p>
          {wa ? (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block font-semibold text-pearl underline underline-offset-4">
              Falar pelo WhatsApp
            </a>
          ) : null}
        </section>
        <section>
          <h2>Cookies</h2>
          <p>O site não usa cookies de propaganda nem de rastreamento. O painel do proprietário guarda apenas a sessão de login no navegador.</p>
        </section>
      </article>
    </>
  );
}
