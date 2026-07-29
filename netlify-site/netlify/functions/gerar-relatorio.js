// Função serverless do Netlify.
// Recebe o "prompt" montado pelo site e chama a API da Anthropic usando
// a chave guardada em segredo nas variáveis de ambiente do Netlify
// (nunca fica exposta no navegador do usuário).
//
// Também valida o token de sessão do usuário (o mesmo emitido no login)
// contra a planilha do Google, para que só quem está logado consiga gerar
// relatórios usando sua chave de API.

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Método não permitido." }) };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "ANTHROPIC_API_KEY não configurada no Netlify. Veja o README.",
      }),
    };
  }

  let prompt, token;
  try {
    const body = JSON.parse(event.body || "{}");
    prompt = body.prompt;
    token = body.token;
    if (!prompt || typeof prompt !== "string") {
      throw new Error("Prompt ausente.");
    }
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: "Corpo da requisição inválido." }) };
  }

  // Valida a sessão contra a planilha, se a URL dela estiver configurada.
  const sheetUrl = process.env.GOOGLE_SHEET_API_URL;
  if (sheetUrl) {
    if (!token) {
      return { statusCode: 401, body: JSON.stringify({ error: "Faça login para gerar relatórios." }) };
    }
    try {
      const checkResp = await fetch(sheetUrl + "?token=" + encodeURIComponent(token));
      const checkData = await checkResp.json();
      if (checkData.error) {
        return { statusCode: 401, body: JSON.stringify({ error: "Sessão inválida ou expirada. Faça login novamente." }) };
      }
    } catch (e) {
      return { statusCode: 502, body: JSON.stringify({ error: "Não foi possível validar sua sessão agora." }) };
    }
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: data.error ? data.error.message : "Erro na API da Anthropic." }),
      };
    }

    const texto = (data.content || [])
      .map((item) => (item.type === "text" ? item.text : ""))
      .filter(Boolean)
      .join("\n")
      .trim();

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: texto }),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
