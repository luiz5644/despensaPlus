/**
 * despensaPlus - Worker intermediário para OCR de cupom fiscal com NVIDIA API
 *
 * Recebe a imagem em base64 do app, valida o token do app (X-App-Token)
 * e consulta a API compatível com OpenAI da NVIDIA (build.nvidia.com)
 * usando um modelo multimodal de visão, retornando estritamente JSON.
 */

export default {
  async fetch(request, env) {
    // Tratamento de preflight CORS
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ erro: 'Método não permitido. Utilize POST.' }, 405);
    }

    // 1. Validação do token do aplicativo
    const expectedToken = env.APP_TOKEN || 'despensa-plus-secret-token';
    const clientToken = request.headers.get('X-App-Token') || request.headers.get('x-app-token');

    if (!clientToken || clientToken !== expectedToken) {
      return jsonResponse({ erro: 'Acesso não autorizado. Verifique o X-App-Token no cabeçalho.' }, 401);
    }

    // 2. Chave de API da NVIDIA
    const nvidiaApiKey = env.NVIDIA_API_KEY;
    if (!nvidiaApiKey) {
      return jsonResponse({
        erro: 'Chave NVIDIA_API_KEY não configurada no Worker. Configure o secret com: wrangler secret put NVIDIA_API_KEY'
      }, 500);
    }

    // 3. Validação do corpo da requisição
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ erro: 'Corpo da requisição inválido. Envie um JSON com { imagemBase64 }.' }, 400);
    }

    const { imagemBase64, mimeType = 'image/jpeg' } = body || {};
    if (!imagemBase64 || typeof imagemBase64 !== 'string') {
      return jsonResponse({ erro: 'Imagem não fornecida ou inválida no campo imagemBase64.' }, 400);
    }

    // Proteção de tamanho: ~15MB base64 máx
    if (imagemBase64.length > 15 * 1024 * 1024) {
      return jsonResponse({ erro: 'Imagem muito grande. Limite máximo de 15MB em base64.' }, 413);
    }

    // Normalização da URL base64
    const cleanBase64 = imagemBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const dataUrl = `data:${mimeType};base64,${cleanBase64}`;

    // 4. Chamada para a API da NVIDIA (OpenAI-compatible)
    const model = env.NVIDIA_MODEL || 'meta/llama-3.2-11b-vision-instruct';
    const nvidiaEndpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';

    const systemPrompt = `Você é um extrator especializado em notas e cupons fiscais brasileiros (NFC-e, CF-e-SAT, DANFE).
Sua tarefa é analisar a imagem do cupom e responder ESTRITAMENTE em formato JSON puro, sem nenhum texto introdutório, sem explicações e sem blocos Markdown.

REGRAS:
1. Ignore CPF, dados pessoais, cartões de crédito e endereço do consumidor.
2. Identifique o nome do estabelecimento (se legível), a data da compra no formato AAAA-MM-DD e o total geral da nota.
3. Extraia cada produto da lista de itens:
   - nome_cupom: o texto exatamente como impresso no cupom (inclusive abreviações como "ARR TP1 5KG").
   - nome_sugerido: um nome padronizado, claro e legível (ex: "Arroz 5kg", "Feijão Carioca 1kg").
   - quantidade: número decimal da quantidade comprada (ex: 1, 1.5, 3.250).
   - unidade: padronizar para uma destas: "un", "kg", "g", "l", "ml", "pct", "cx". Se não souber, use "un".
   - valor_unitario: valor de cada unidade/kg em reais (ex: 5.49).
   - valor_total: valor total do item (quantidade * valor_unitario) em reais (ex: 10.98).
4. Utilize números decimais com ponto (.), nunca com vírgula.
5. Se não tiver certeza de algum campo (data, total, etc.), use null em vez de inventar dados.
6. A saída DEVE ser estritamente no esquema:
{
  "estabelecimento": string ou null,
  "data": "AAAA-MM-DD" ou null,
  "total_nota": number ou null,
  "itens": [
    {
      "nome_cupom": string,
      "nome_sugerido": string,
      "quantidade": number,
      "unidade": string,
      "valor_unitario": number,
      "valor_total": number
    }
  ]
}`;

    try {
      const response = await fetch(nvidiaEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${nvidiaApiKey}`
        },
        body: JSON.stringify({
          model: model,
          messages: [
            {
              role: 'system',
              content: systemPrompt
            },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'Extraia os itens deste cupom fiscal conforme as instruções. Retorne apenas o JSON.'
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: dataUrl
                  }
                }
              ]
            }
          ],
          temperature: 0.1,
          max_tokens: 3000
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        return jsonResponse({
          erro: `Falha na API da NVIDIA (${response.status}): ${errorText.slice(0, 200)}`
        }, 502);
      }

      const nvidiaData = await response.json();
      const content = nvidiaData?.choices?.[0]?.message?.content;

      if (!content || typeof content !== 'string') {
        return jsonResponse({ erro: 'Resposta vazia recebida do modelo de IA.' }, 502);
      }

      // Limpeza da resposta JSON (remover cercas de markdown e caracteres extras)
      const parsedJson = extrairLimparJson(content);
      if (!parsedJson) {
        return jsonResponse({
          erro: 'A IA não retornou um JSON válido legível.',
          bruto: content.slice(0, 300)
        }, 502);
      }

      const notaNormalizada = normalizarRespostaNota(parsedJson);
      return jsonResponse(notaNormalizada, 200);

    } catch (err) {
      return jsonResponse({
        erro: 'Erro de comunicação ao processar a nota fiscal: ' + (err.message || String(err))
      }, 500);
    }
  }
};

/**
 * Remove blocos de código Markdown e extrai o primeiro JSON válido encontrado
 */
function extrairLimparJson(texto) {
  let limpo = texto.trim();
  // Remove ```json ... ``` ou ``` ... ```
  limpo = limpo.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Se ainda houver texto ao redor, tenta encontrar o bloco entre a primeira '{' e a última '}'
  const inicio = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  if (inicio !== -1 && fim !== -1 && fim > inicio) {
    limpo = limpo.substring(inicio, fim + 1);
  }

  try {
    return JSON.parse(limpo);
  } catch {
    // Tenta substituir vírgulas numéricas comuns em pt-BR se JSON.parse falhou
    const regexVirgula = /(\d+),(\d+)/g;
    const ajustado = limpo.replace(regexVirgula, '$1.$2');
    try {
      return JSON.parse(ajustado);
    } catch {
      return null;
    }
  }
}

/**
 * Valida e garante os tipos esperados no JSON da nota
 */
function normalizarRespostaNota(dados) {
  const parseNum = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (!v) return 0;
    const n = Number(String(v).replace(',', '.').replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) ? n : 0;
  };

  const itens = Array.isArray(dados?.itens) ? dados.itens.map(item => {
    const nomeCupom = String(item.nome_cupom || item.nome || '').trim();
    const nomeSugerido = String(item.nome_sugerido || item.nome_cupom || item.nome || 'Produto').trim();
    const quantidade = Math.max(0.001, parseNum(item.quantidade) || 1);
    const valorUnitario = Math.max(0, parseNum(item.valor_unitario));
    let valorTotal = parseNum(item.valor_total);

    if (valorTotal <= 0 && valorUnitario > 0) {
      valorTotal = Math.round(quantidade * valorUnitario * 100) / 100;
    }

    // Normaliza unidade para uma permitida
    let unidade = String(item.unidade || 'un').toLowerCase().trim();
    const unidadesValidas = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'];
    if (!unidadesValidas.includes(unidade)) {
      if (unidade.includes('kg') || unidade.includes('kilo')) unidade = 'kg';
      else if (unidade.includes('gram') || unidade === 'gr') unidade = 'g';
      else if (unidade.includes('lit') || unidade === 'lt') unidade = 'l';
      else if (unidade.includes('ml')) unidade = 'ml';
      else if (unidade.includes('pac') || unidade.includes('pct')) unidade = 'pct';
      else if (unidade.includes('cai') || unidade.includes('cx')) unidade = 'cx';
      else unidade = 'un';
    }

    return {
      nome_cupom: nomeCupom || nomeSugerido,
      nome_sugerido: nomeSugerido,
      quantidade: Math.round(quantidade * 1000) / 1000,
      unidade,
      valor_unitario: Math.round(valorUnitario * 100) / 100,
      valor_total: Math.round(valorTotal * 100) / 100
    };
  }).filter(i => i.nome_cupom || i.nome_sugerido) : [];

  const dataValida = typeof dados?.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dados.data)
    ? dados.data
    : null;

  const totalNota = dados?.total_nota != null ? parseNum(dados.total_nota) : null;

  return {
    estabelecimento: dados?.estabelecimento ? String(dados.estabelecimento).trim() : null,
    data: dataValida,
    total_nota: totalNota != null ? Math.round(totalNota * 100) / 100 : null,
    itens
  };
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-App-Token',
    'Access-Control-Max-Age': '86400'
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders()
    }
  });
}
