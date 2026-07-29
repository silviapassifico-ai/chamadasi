# Caderneta de Chamada — Netlify + Google Sheets (com login) + IA

Este site tem três peças:

1. **`index.html`** — o site em si (tela de login + abas Alunos, Chamada,
   Relatórios).
2. **`google-apps-script/Code.gs`** — um script que roda "dentro" de uma
   planilha do Google e funciona como banco de dados e sistema de login. Nele
   ficam salvos os usuários (com senha protegida por hash), as sessões e os
   dados da chamada — tudo acessível de qualquer dispositivo.
3. **`netlify/functions/gerar-relatorio.js`** — uma função do Netlify que
   chama a IA (Claude) para escrever o parágrafo do relatório, guardando sua
   chave de API em segredo, e que só funciona para quem está logado.

---

## Parte 1 — Configurar a planilha (Google Sheets)

1. Acesse https://sheets.google.com e crie uma planilha nova. (Não precisa
   criar abas manualmente — o script cria "Alunos", "Registros", "Usuarios" e
   "Sessoes" sozinho na primeira vez que forem usadas.)
2. Vá em **Extensões → Apps Script**.
3. Apague o conteúdo padrão do arquivo `Código.gs` e cole todo o conteúdo do
   arquivo `google-apps-script/Code.gs` (está nesta pasta).
4. No topo do script, troque:
   ```
   const SENHA_SALT = "TROQUE_POR_UM_TEXTO_SECRETO_SEU";
   ```
   por um texto único e secreto seu. Isso entra no cálculo do hash das senhas
   — troque antes de criar o primeiro usuário (se trocar depois, as senhas já
   cadastradas param de funcionar e terão que ser recriadas).
5. Clique em **Implantar → Nova implantação**.
   - Tipo: **App da Web**.
   - Executar como: **Eu** (seu e-mail).
   - Quem tem acesso: **Qualquer pessoa**.
6. Clique em **Implantar**. Na primeira vez, o Google vai pedir autorização —
   é normal aparecer um aviso de "app não verificado" porque é um script seu;
   clique em **Avançado** → **Acessar [nome do projeto] (não seguro)** → **Permitir**.
7. Copie a **URL do app da Web** (termina em `/exec`).

### Criar seu usuário de login

1. Volte para a planilha e recarregue a página do navegador.
2. Vai aparecer um menu novo na barra: **"Caderneta de Chamada"**.
3. Clique em **Caderneta de Chamada → Criar novo usuário de login...**
4. Informe um nome de usuário e uma senha. Pronto — esse será o login usado
   no site. Repita o processo para criar mais de um usuário (ex: outros
   professores), se quiser.

---

## Parte 2 — Configurar o site (`index.html`)

Abra o `index.html` e procure esta linha perto do início do `<script>`:

```js
const SHEET_API_URL = "COLE_AQUI_A_URL_DO_SEU_WEB_APP";
```

Substitua pela URL copiada na Parte 1:

```js
const SHEET_API_URL = "https://script.google.com/macros/s/SEU_ID_AQUI/exec";
```

---

## Parte 3 — Configurar a geração do relatório por IA

1. Acesse https://console.anthropic.com, crie/entre numa conta e configure um
   método de pagamento (a API é paga por uso, separada da assinatura do Claude).
2. Em "API Keys", gere uma chave (`sk-ant-...`).
3. Essa chave vai como variável de ambiente **no Netlify** (não no código) —
   veja a Parte 4.

---

## Parte 4 — Publicar no Netlify

**Opção A — via CLI:**
```bash
npm install -g netlify-cli
netlify deploy        # teste
netlify deploy --prod # publicação definitiva
```

**Opção B — via GitHub:**
1. Suba esta pasta (menos `google-apps-script/`, que não precisa ir para o
   Netlify) para um repositório no GitHub.
2. No painel do Netlify → **Add new site → Import an existing project** →
   conecte o repositório. O "Publish directory" pode ficar `.` (o
   `netlify.toml` já cuida disso).

**Depois de publicar, configure as variáveis de ambiente:**

No painel do site → **Site configuration → Environment variables**, adicione:

| Nome | Valor |
|---|---|
| `ANTHROPIC_API_KEY` | a chave copiada na Parte 3 |
| `GOOGLE_SHEET_API_URL` | a mesma URL da Parte 1 (protege a geração de relatório para só funcionar com login válido) |

Depois, faça um novo deploy ("Trigger deploy") para as variáveis valerem.

---

## Testando tudo

1. Abra o site publicado — deve aparecer a tela de login.
2. Entre com o usuário/senha criados na Parte 1.
3. Cadastre um aluno — se tudo estiver certo, ele já aparece se você abrir o
   site em outro dispositivo/navegador e fizer login (a planilha é a fonte
   única dos dados).
4. Faça uma chamada e confira se os dados aparecem na planilha do Google.
5. Na aba Relatórios, gere o parágrafo com IA e baixe o PDF.
6. Teste o botão **Sair** — ele deve te devolver à tela de login.

## Como funciona o login, por baixo dos panos

- As senhas nunca ficam salvas em texto puro: o script guarda um hash
  (SHA-256 com um "sal" secreto) na aba `Usuarios`.
- Ao logar, o script gera um token aleatório e guarda na aba `Sessoes`, com
  validade de 12 horas. O site guarda esse token no navegador (não a senha) e
  o envia a cada requisição.
- Sessões expiradas são apagadas automaticamente e o site pede login de novo.

## Limitações a saber

- **Não é um sistema de login robusto de nível empresarial** — não há
  recuperação de senha, bloqueio por tentativas, nem 2FA. Para o uso de uma
  caderneta escolar isso costuma ser suficiente, mas não guarde dados
  sensíveis demais dependendo só disso.
- **Sem controle de conflito de edição**: se duas pessoas salvarem ao mesmo
  tempo, a última gravação sobrescreve a planilha inteira.
- **Criação de usuários**: só pode ser feita por quem tem acesso de edição à
  planilha (via o menu do Apps Script). Não existe uma tela de "criar conta"
  pública no site — isso é proposital, para não permitir que qualquer pessoa
  crie seu próprio login.
- **Volume de dados**: a cada salvamento, o script reescreve as abas de
  alunos/registros inteiras. Funciona bem para centenas de linhas.
