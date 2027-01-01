# Recuperação de senha

No plano atual do Supabase, o modelo padrão de e-mail não pode ser editado sem SMTP próprio ou upgrade. Para que o link funcione mesmo quando o e-mail é aberto em outro navegador, a solicitação de recuperação usa o fluxo implícito apenas nessa operação. O restante da autenticação continua em PKCE.

O e-mail padrão usa `{{ .ConfirmationURL }}` e retorna à rota pública `/auth/recovery`. Essa página lê os tokens somente no navegador, remove imediatamente o fragmento da URL, grava a sessão nos cookies via `@supabase/ssr` e abre `/update-password`.

Em **Authentication → URL Configuration → Redirect URLs**, autorize exatamente `https://meu-money-swart.vercel.app/auth/recovery`. Não substitua os callbacks já existentes. Depois de publicar o aplicativo, solicite um novo e-mail: links anteriores continuam usando o fluxo antigo e cada link só pode ser utilizado uma vez.
