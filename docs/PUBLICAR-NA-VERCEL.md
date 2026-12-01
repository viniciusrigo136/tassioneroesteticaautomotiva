# Publicar na Vercel

O site roda na Vercel e o banco no Supabase. A Vercel publica sozinha toda vez que algo é enviado para o branch `main` do GitHub.

## 1. Banco de dados (uma vez, e sempre que houver migração nova)

No PowerShell, na pasta do projeto:

```powershell
npx supabase db push --linked
```

Se for um projeto Supabase novo, antes rode `npx supabase login` e `npx supabase link --project-ref SEU_REF`.

## 2. Criar o projeto na Vercel

1. Entre em vercel.com com a conta do GitHub.
2. Clique em **Add New → Project** e escolha o repositório `tassioneroesteticaautomotiva` (se não aparecer, clique em **Adjust GitHub App Permissions** e libere o repositório).
3. Em **Framework Preset**, deixe **Other**. Em **Build Command**, coloque `npm run build`. Deixe **Output Directory** em branco.
4. Abra **Environment Variables** e cadastre as três:

| Nome | Valor |
|---|---|
| `VITE_SUPABASE_URL` | `https://SEU_REF.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | a chave `sb_publishable_...` (Supabase → Project Settings → API Keys) |
| `VITE_SITE_URL` | o endereço do site, sem barra no fim. No primeiro deploy pode deixar vazio. |

Nunca cadastre a chave `sb_secret_...` (ou `service_role`).

5. Clique em **Deploy**. Em 1 a 2 minutos aparece o endereço, algo como `https://tassioneroesteticaautomotiva.vercel.app`.
6. Volte em **Settings → Environment Variables**, preencha `VITE_SITE_URL` com esse endereço e faça **Deployments → ⋯ → Redeploy**. Isso faz a prévia dos links no WhatsApp (imagem e título) funcionar.

## 3. Avisar o Supabase do endereço novo

No Supabase, **Authentication → URL Configuration**:

- **Site URL**: o endereço da Vercel (ou o domínio próprio).
- **Redirect URLs**: adicione o mesmo endereço com `/**` no fim, e mantenha `http://localhost:3000/**` para testes.

E confira em **Authentication → Sign In / Providers** que **Allow new users to sign up** está desligado.

## 4. Domínio próprio (opcional, ex.: tassionero.com.br)

1. Compre o domínio (Registro.br para `.com.br`).
2. Na Vercel: **Settings → Domains → Add** e digite o domínio. A Vercel mostra os registros DNS.
3. No Registro.br, em **DNS**, crie os registros que a Vercel mostrou. Em algumas horas o domínio funciona com cadeado (HTTPS).
4. Atualize `VITE_SITE_URL` na Vercel e a **Site URL** no Supabase para o domínio novo e faça um Redeploy.

## 5. Conferir depois de publicar

- [ ] Abrir o site no celular: carro 3D, serviços e preços aparecem, sem o selo "Prévia".
- [ ] Fazer um agendamento de teste até a tela de confirmação.
- [ ] Entrar em `/admin` com o login do dono, confirmar o pedido de teste e abrir o link de acompanhamento.
- [ ] Mandar uma foto pelo painel e ver se ela aparece no link.
- [ ] Recusar o pedido de teste para liberar o horário.
- [ ] Colar o endereço do site numa conversa do WhatsApp e ver se aparece a imagem de prévia.
