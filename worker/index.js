/**
 * despensaPlus - Worker intermediário para OCR com NVIDIA API
 *
 * Rotas:
 * - GET  /health              verifica token e configuração do Worker
 * - POST /api/ocr-nota        lê cupom fiscal e devolve JSON normalizado
 * - POST /api/ocr-etiqueta    lê etiqueta de gôndola e devolve JSON normalizado
 *
 * A chave da NVIDIA (NVIDIA_API_KEY) fica somente nos secrets do Cloudflare.
 * O app envia o token compartilhado no cabeçalho X-App-Token.
 */

const VERSAO = '1.2.1';
const ENDPOINT_NVIDIA = 'https://integrate.api.nvidia.com/v1/chat/completions';
const ENDPOINT_MODELOS = 'https://integrate.api.nvidia.com/v1/models';
const MODELO_RESERVA_PADRAO = 'meta/llama-3.2-11b-vision-instruct';
const TIMEOUT_NVIDIA_MS = 40000;
const TIMEOUT_MODELOS_MS = 10000;
const LIMITE_IMAGEM_BASE64 = 15 * 1024 * 1024;

let cacheModelo = { valor: null, expiraEm: 0 };

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    const url = new URL(request.url);
    const caminho = url.pathname.replace(/\/+$/, '') || '/';

    if (caminho === '/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ erro: 'Método não permitido. Utilize GET.' }, 405);
      }
      return tratarHealth(request, env);
    }

    let tipo = null;
    if (caminho === '/api/ocr-nota' || (caminho === '/' && request.method === 'POST')) {
      tipo = 'nota';
    } else if (caminho === '/api/ocr-etiqueta') {
      tipo = 'etiqueta';
    }

    if (!tipo) {
      return jsonResponse({
        erro: 'Rota não encontrada. Use /api/ocr-nota, /api/ocr-etiqueta ou /health.'
      }, 404);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ erro: 'Método não permitido. Utilize POST.' }, 405);
    }

    return processarOcr(request, env, tipo);
  }
};

async function tratarHealth(request, env) {
  const erroToken = validarToken(request, env);
  if (erroToken) return erroToken;

  return jsonResponse({
    ok: true,
    servico: 'despensaPlus-ocr',
    versao: VERSAO,
    nvidia_configurada: Boolean(env.NVIDIA_API_KEY),
    modelo_principal: env.NVIDIA_MODEL || 'auto',
    modelo_reserva: env.NVIDIA_MODEL_FALLBACK || MODELO_RESERVA_PADRAO
  }, 200);
}

async function processarOcr(request, env, tipo) {
  const erroToken = validarToken(request, env);
  if (erroToken) return erroToken;

  if (!env.NVIDIA_API_KEY) {
    return jsonResponse({
      erro: 'NVIDIA_API_KEY não configurada no Worker. Configure o secret com: wrangler secret put NVIDIA_API_KEY',
      codigo: 'NVIDIA_API_KEY_AUSENTE'
    }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({
      erro: 'Corpo da requisição inválido. Envie um JSON com { imagemBase64 }.',
      codigo: 'CORPO_INVALIDO'
    }, 400);
  }

  const { imagemBase64, mimeType = 'image/jpeg' } = body || {};
  if (!imagemBase64 || typeof imagemBase64 !== 'string') {
    return jsonResponse({
      erro: 'Imagem não fornecida ou inválida no campo imagemBase64.',
      codigo: 'IMAGEM_INVALIDA'
    }, 400);
  }

  if (imagemBase64.length > LIMITE_IMAGEM_BASE64) {
    return jsonResponse({
      erro: 'Imagem muito grande. Limite máximo de 15MB em base64.',
      codigo: 'IMAGEM_GRANDE'
    }, 413);
  }

  const cleanBase64 = imagemBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    return jsonResponse({
      erro: 'Imagem vazia. Envie a foto novamente.',
      codigo: 'IMAGEM_INVALIDA'
    }, 400);
  }

  const dataUrl = `data:${mimeType};base64,${cleanBase64}`;
  const prompt = tipo === 'etiqueta' ? PROMPT_ETIQUETA : PROMPT_NOTA;
  const modelos = await obterModelos(env, env.NVIDIA_API_KEY);
  const resultado = await extrairComModelos(modelos, prompt, dataUrl, env.NVIDIA_API_KEY, tipo);

  if (!resultado.ok) {
    return respostaErroNvidia(resultado.erro, tipo);
  }

  const normalizada = tipo === 'etiqueta'
    ? normalizarRespostaEtiqueta(resultado.json)
    : normalizarRespostaNota(resultado.json);

  return jsonResponse(normalizada, 200);
}

function validarToken(request, env) {
  if (!env.APP_TOKEN) {
    return jsonResponse({
      erro: 'APP_TOKEN não configurado no Worker. Defina o secret com: wrangler secret put APP_TOKEN',
      codigo: 'APP_TOKEN_AUSENTE'
    }, 500);
  }

  const clientToken = request.headers.get('X-App-Token') || request.headers.get('x-app-token') || '';
  if (!clientToken || !compararSeguro(clientToken, env.APP_TOKEN)) {
    return jsonResponse({
      erro: 'Acesso não autorizado. Verifique o token do Worker em Configurações.',
      codigo: 'TOKEN_INVALIDO'
    }, 401);
  }

  return null;
}

function compararSeguro(a, b) {
  const textoA = String(a == null ? '' : a);
  const textoB = String(b == null ? '' : b);
  if (!textoA || !textoB || textoA.length !== textoB.length) return false;

  let diferenca = 0;
  for (let i = 0; i < textoA.length; i += 1) {
    diferenca |= textoA.charCodeAt(i) ^ textoB.charCodeAt(i);
  }
  return diferenca === 0;
}

/**
 * Monta a lista de modelos: principal e reserva.
 * Se NVIDIA_MODEL estiver vazio ou "auto", consulta /v1/models e escolhe
 * o modelo de visão/OCR mais capaz disponível na conta.
 */
async function obterModelos(env, apiKey) {
  let principal = String(env.NVIDIA_MODEL || '').trim();
  if (/^(auto|automatico|automático|automatic)$/i.test(principal)) principal = '';

  const reserva = String(env.NVIDIA_MODEL_FALLBACK || MODELO_RESERVA_PADRAO).trim() ||
    MODELO_RESERVA_PADRAO;

  let dinamico = null;
  if (!principal) {
    dinamico = await escolherModeloDisponivel(apiKey);
  }

  const lista = [];
  [principal, dinamico, reserva].forEach((modelo) => {
    if (modelo && lista.indexOf(modelo) === -1) lista.push(modelo);
  });

  return lista.slice(0, 2);
}

async function escolherModeloDisponivel(apiKey) {
  const agora = Date.now();
  if (cacheModelo.valor && cacheModelo.expiraEm > agora) return cacheModelo.valor;

  try {
    const resposta = await fetchComTimeout(ENDPOINT_MODELOS, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` }
    }, TIMEOUT_MODELOS_MS);

    if (!resposta.ok) return null;

    const dados = await resposta.json();
    const ids = Array.isArray(dados && dados.data)
      ? dados.data.map((modelo) => String(modelo && modelo.id || '')).filter(Boolean)
      : [];

    const escolhido = escolherModeloVisao(ids);
    cacheModelo = { valor: escolhido, expiraEm: agora + 60 * 60 * 1000 };
    return escolhido;
  } catch {
    return null;
  }
}

function escolherModeloVisao(ids) {
  const preferencias = [
    /llama-3\.2-90b-vision/i,
    /qwen2\.5-vl-72b/i,
    /qwen2\.5-vl-32b/i,
    /llama-3\.2-11b-vision/i,
    /phi-4-multimodal/i,
    /phi-3\.5-vision/i,
    /qwen2\.5-vl-7b/i,
    /nemotron.*(vision|vl)/i,
    /llava/i,
    /(vision|multimodal|ocr|image|vl)/i
  ];

  for (const preferencia of preferencias) {
    const encontrado = ids.find((id) => preferencia.test(id));
    if (encontrado) return encontrado;
  }

  return null;
}

async function extrairComModelos(modelos, prompt, dataUrl, apiKey, tipo) {
  let ultimoErro = null;

  for (let i = 0; i < modelos.length; i += 1) {
    const modelo = modelos[i];

    try {
      const resposta = await fetchComTimeout(ENDPOINT_NVIDIA, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: modelo,
          messages: [
            { role: 'system', content: prompt },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: tipo === 'etiqueta'
                    ? 'Leia esta etiqueta de preço e retorne apenas o JSON.'
                    : 'Extraia os itens deste cupom fiscal conforme as instruções. Retorne apenas o JSON.'
                },
                {
                  type: 'image_url',
                  image_url: { url: dataUrl }
                }
              ]
            }
          ],
          temperature: 0.1,
          top_p: 0.9,
          max_tokens: tipo === 'etiqueta' ? 1200 : 3000
        })
      }, TIMEOUT_NVIDIA_MS);

      if (!resposta.ok) {
        const texto = await resposta.text();
        ultimoErro = {
          tipo: 'http',
          status: resposta.status,
          detalhe: texto.slice(0, 300),
          modelo
        };
        continue;
      }

      let dados;
      try {
        dados = await resposta.json();
      } catch {
        ultimoErro = { tipo: 'json', detalhe: 'Resposta da NVIDIA não é JSON.', modelo };
        continue;
      }

      const content = dados?.choices?.[0]?.message?.content;
      if (!content || typeof content !== 'string') {
        ultimoErro = { tipo: 'vazio', detalhe: 'Resposta vazia da NVIDIA.', modelo };
        continue;
      }

      const parsedJson = extrairLimparJson(content);
      if (!parsedJson) {
        ultimoErro = { tipo: 'json', detalhe: content.slice(0, 300), modelo };
        continue;
      }

      return { ok: true, json: parsedJson, modelo };
    } catch (erro) {
      ultimoErro = {
        tipo: erro && (erro.name === 'AbortError' || erro.name === 'TimeoutError') ? 'timeout' : 'rede',
        detalhe: String(erro && erro.message || erro),
        modelo
      };
    }
  }

  return { ok: false, erro: ultimoErro };
}

function fetchComTimeout(url, options, ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
  }

  if (typeof AbortController === 'function') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  return fetch(url, options);
}

function respostaErroNvidia(erro, tipo) {
  const alvo = tipo === 'etiqueta' ? 'etiqueta' : 'nota fiscal';

  if (!erro) {
    return jsonResponse({
      erro: `Não foi possível processar a ${alvo}. Tente novamente ou use o cadastro manual.`,
      codigo: 'NVIDIA_INDISPONIVEL'
    }, 502);
  }

  if (erro.tipo === 'timeout') {
    return jsonResponse({
      erro: 'O tempo de resposta da NVIDIA esgotou. Tente novamente ou use o cadastro manual.',
      codigo: 'TIMEOUT'
    }, 504);
  }

  if (erro.tipo === 'json') {
    return jsonResponse({
      erro: 'A IA não retornou um JSON válido. Tente novamente ou use o cadastro manual.',
      codigo: 'JSON_INVALIDO'
    }, 502);
  }

  if (erro.tipo === 'http' && erro.status === 429) {
    return jsonResponse({
      erro: 'Limite de uso da NVIDIA atingido. Tente novamente mais tarde ou use o cadastro manual.',
      codigo: 'NVIDIA_LIMITE'
    }, 429);
  }

  if (erro.tipo === 'http' && (erro.status === 401 || erro.status === 403)) {
    return jsonResponse({
      erro: 'A chave NVIDIA_API_KEY foi recusada. Confira o secret no Worker ou use o cadastro manual.',
      codigo: 'NVIDIA_CHAVE_INVALIDA'
    }, 502);
  }

  return jsonResponse({
    erro: 'Serviço de leitura da NVIDIA indisponível no momento. Tente novamente ou use o cadastro manual.',
    codigo: 'NVIDIA_INDISPONIVEL',
    detalhe: erro.detalhe ? String(erro.detalhe).slice(0, 200) : undefined
  }, 502);
}

/**
 * Remove blocos de código Markdown e extrai o primeiro JSON válido encontrado.
 */
function extrairLimparJson(texto) {
  let limpo = String(texto || '').trim();
  limpo = limpo.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const inicio = limpo.indexOf('{');
  const fim = limpo.lastIndexOf('}');
  if (inicio !== -1 && fim !== -1 && fim > inicio) {
    limpo = limpo.substring(inicio, fim + 1);
  }

  try {
    return JSON.parse(limpo);
  } catch {
    const ajustado = limpo.replace(/(\d+),(\d+)/g, '$1.$2');
    try {
      return JSON.parse(ajustado);
    } catch {
      return null;
    }
  }
}

function parseNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
  if (!valor) return 0;
  const numero = Number(String(valor).replace(',', '.').replace(/[^0-9.]/g, ''));
  return Number.isFinite(numero) ? numero : 0;
}

function normalizarRespostaNota(dados) {
  const itens = Array.isArray(dados?.itens) ? dados.itens.map((item) => {
    const nomeCupom = String(item.nome_cupom || item.nome || '').trim();
    const nomeSugerido = String(item.nome_sugerido || item.nome_cupom || item.nome || 'Produto').trim();
    const quantidade = Math.max(0.001, parseNumero(item.quantidade) || 1);
    const valorUnitario = Math.max(0, parseNumero(item.valor_unitario));
    let valorTotal = parseNumero(item.valor_total);

    if (valorTotal <= 0 && valorUnitario > 0) {
      valorTotal = Math.round(quantidade * valorUnitario * 100) / 100;
    }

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
  }).filter((item) => item.nome_cupom || item.nome_sugerido) : [];

  const dataValida = typeof dados?.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dados.data)
    ? dados.data
    : null;

  const totalNota = dados?.total_nota != null ? parseNumero(dados.total_nota) : null;

  return {
    estabelecimento: dados?.estabelecimento ? String(dados.estabelecimento).trim() : null,
    data: dataValida,
    total_nota: totalNota != null ? Math.round(totalNota * 100) / 100 : null,
    itens
  };
}

function textoOuNull(valor) {
  if (valor == null) return null;
  const texto = String(valor).trim();
  return texto ? texto : null;
}

/**
 * Converte preços de etiqueta em número. Aceita "R$ 33,69", "21,69",
 * "1.234,56" e "3369" (últimos dois dígitos como centavos).
 */
function parsePreco(valor) {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : null;
  }

  let texto = String(valor == null ? '' : valor).trim();
  if (!texto) return null;

  texto = texto.replace(/r\$/gi, '').replace(/\s|\u00a0/g, '');
  const negativo = texto.charAt(0) === '-';
  texto = texto.replace(/[^0-9.,]/g, '');
  if (!texto) return null;

  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '').replace(',', '.');
  } else {
    const partes = texto.split('.');
    if (partes.length > 2) {
      const decimal = partes.pop();
      texto = partes.join('') + '.' + decimal;
    } else if (partes.length === 2 && partes[1].length === 3) {
      texto = partes.join('');
    } else if (partes.length === 1 && texto.length >= 3) {
      texto = texto.slice(0, -2) + '.' + texto.slice(-2);
    }
  }

  let numero = Number(texto);
  if (!Number.isFinite(numero)) return null;
  if (negativo) numero = -numero;
  return Math.round(numero * 100) / 100;
}

function validarEan(codigo) {
  const digitos = String(codigo == null ? '' : codigo).replace(/\D/g, '');
  if (digitos.length !== 8 && digitos.length !== 13 && digitos.length !== 14) return false;

  let soma = 0;
  let peso = 3;
  for (let i = digitos.length - 2; i >= 0; i -= 1) {
    soma += Number(digitos.charAt(i)) * peso;
    peso = peso === 3 ? 1 : 3;
  }

  return ((10 - (soma % 10)) % 10) === Number(digitos.charAt(digitos.length - 1));
}

function normalizarCodigoBarras(valor) {
  const digitos = String(valor == null ? '' : valor).replace(/\D/g, '');
  if (!digitos) return { codigo: null, confiavel: false };

  const candidatos = [digitos];
  if (digitos.length === 7) candidatos.push('0' + digitos);
  if (digitos.length === 12) candidatos.push('0' + digitos);
  if (digitos.length === 13) candidatos.push('0' + digitos);

  for (const candidato of candidatos) {
    if (validarEan(candidato)) return { codigo: candidato, confiavel: true };
  }

  return { codigo: null, confiavel: false };
}

function normalizarUnidade(valor) {
  const texto = String(valor == null ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (!texto) return 'un';
  if (texto.includes('kg') || texto.includes('kilo')) return 'kg';
  if (texto.includes('ml')) return 'ml';
  if (texto.includes('gram') || texto === 'g' || texto === 'gr') return 'g';
  if (texto.includes('lit') || texto === 'l' || texto === 'lt') return 'l';
  if (texto.includes('pac') || texto.includes('pct')) return 'pct';
  if (texto.includes('caixa') || texto.includes('cai') || texto === 'cx') return 'cx';
  return 'un';
}

function dataISOValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
  const partes = String(iso).split('-');
  const ano = Number(partes[0]);
  const mes = Number(partes[1]);
  const dia = Number(partes[2]);
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
}

function normalizarData(valor) {
  let texto = textoOuNull(valor);
  if (!texto) return null;

  texto = texto.split(/[ T]/)[0].trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return dataISOValida(texto) ? texto : null;
  }

  const compacta = texto.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compacta) {
    const iso = compacta[1] + '-' + compacta[2] + '-' + compacta[3];
    return dataISOValida(iso) ? iso : null;
  }

  const brasileira = texto.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (brasileira) {
    const dia = Number(brasileira[1]);
    const mes = Number(brasileira[2]);
    let ano = Number(brasileira[3]);
    if (ano < 100) ano += 2000;

    const iso = String(ano).padStart(4, '0') + '-' +
      String(mes).padStart(2, '0') + '-' +
      String(dia).padStart(2, '0');
    return dataISOValida(iso) ? iso : null;
  }

  return null;
}

function normalizarRespostaEtiqueta(dados) {
  const bruto = dados && typeof dados === 'object' ? dados : {};

  const nomeEtiqueta = textoOuNull(bruto.nome_etiqueta || bruto.nome);
  const nomeSugerido = textoOuNull(bruto.nome_sugerido) || nomeEtiqueta;
  let preco = parsePreco(bruto.preco);
  if (preco == null) preco = parsePreco(bruto.valor);

  let precoPromocional = parsePreco(bruto.preco_promocional);
  if (precoPromocional != null && precoPromocional <= 0) precoPromocional = null;

  const codigo = normalizarCodigoBarras(bruto.codigo_barras || bruto.ean);

  return {
    nome_etiqueta: nomeEtiqueta,
    nome_sugerido: nomeSugerido,
    marca: textoOuNull(bruto.marca),
    embalagem: textoOuNull(bruto.embalagem),
    preco,
    unidade_preco: normalizarUnidade(bruto.unidade_preco || bruto.unidade),
    preco_promocional: precoPromocional,
    codigo_barras: codigo.codigo,
    codigo_barras_confiavel: codigo.confiavel,
    codigo_interno: textoOuNull(bruto.codigo_interno),
    data_etiqueta: normalizarData(bruto.data_etiqueta || bruto.data)
  };
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

const PROMPT_NOTA = `Você é um extrator especializado em notas e cupons fiscais brasileiros (NFC-e, CF-e-SAT, DANFE).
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

const PROMPT_ETIQUETA = `Você é um extrator especializado em etiquetas de preço de gôndola de supermercados brasileiros.
Analise a imagem e responda ESTRITAMENTE em JSON puro, sem texto introdutório, sem explicações e sem blocos Markdown.

REGRAS:
1. Leia apenas a etiqueta de preço. Ignore produtos ao fundo, pessoas, carrinhos e textos que não sejam da etiqueta.
2. nome_etiqueta: texto do nome do produto exatamente como aparece na etiqueta.
3. nome_sugerido: nome padronizado, claro e legível (ex.: "Arroz Branco 5kg").
4. marca: marca do produto, se legível.
5. embalagem: peso, volume ou quantidade da embalagem (ex.: "5kg", "1L", "500g").
6. preco: preço principal em reais, como número decimal com ponto (ex.: 33.69). Se houver "de/por", use o preço "por" em preco_promocional e o preço "de" em preco.
7. unidade_preco: unidade a que o preço se refere: "un", "kg", "g", "l", "ml", "pct" ou "cx".
8. preco_promocional: preço promocional em reais, ou null.
9. codigo_barras: apenas os dígitos do código de barras (EAN-13, EAN-8 ou GTIN-14), ou null.
10. codigo_interno: código interno da loja, se houver, ou null.
11. data_etiqueta: data impressa no formato AAAA-MM-DD, ou null.
12. Não invente dados. Se não tiver certeza, use null.
13. A saída DEVE seguir exatamente este esquema:
{
  "nome_etiqueta": string ou null,
  "nome_sugerido": string ou null,
  "marca": string ou null,
  "embalagem": string ou null,
  "preco": number ou null,
  "unidade_preco": string ou null,
  "preco_promocional": number ou null,
  "codigo_barras": string ou null,
  "codigo_interno": string ou null,
  "data_etiqueta": "AAAA-MM-DD" ou null
}`;
