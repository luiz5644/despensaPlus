/*
 * despensaPlus - Configurações do serviço de OCR (Cloudflare Worker)
 *
 * A URL e o token do Worker são informados pelo usuário na tela Configurações.
 * Eles ficam em uma chave própria do localStorage, separada dos dados do app,
 * e por isso NÃO entram no backup JSON.
 *
 * A chave da NVIDIA (NVIDIA_API_KEY) fica 100% segura como secret no Cloudflare
 * Worker e NUNCA é colocada neste arquivo nem no aplicativo.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.ocrConfig = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CHAVE = 'despensaPlus:ocrConfig:v1';
  var CAMINHOS = {
    nota: '/api/ocr-nota',
    etiqueta: '/api/ocr-etiqueta',
    health: '/health'
  };

  function armazenamento() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (erro) {
      // localStorage indisponível (modo privado ou ambiente de teste).
    }
    return null;
  }

  /**
   * Aceita a URL base do Worker ou uma URL colada com /api/ocr-nota,
   * /api/ocr-etiqueta ou /health no final e devolve sempre a base limpa.
   */
  function normalizarUrl(url) {
    var texto = String(url == null ? '' : url).trim();
    if (!texto) return '';
    texto = texto.replace(/\/+$/, '');
    texto = texto.replace(/\/api\/ocr-(?:nota|etiqueta)$/i, '');
    texto = texto.replace(/\/health$/i, '');
    return texto.replace(/\/+$/, '');
  }

  function urlValida(url) {
    var texto = normalizarUrl(url);
    if (!texto) return false;
    try {
      var parsed = new URL(texto);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (erro) {
      return false;
    }
  }

  function carregar() {
    var bruto = null;
    var store = armazenamento();
    if (store) {
      try {
        bruto = JSON.parse(store.getItem(CHAVE) || '{}');
      } catch (erro) {
        bruto = null;
      }
    }

    var dados = bruto && typeof bruto === 'object' ? bruto : {};
    return {
      workerUrl: normalizarUrl(dados.workerUrl),
      appToken: String(dados.appToken == null ? '' : dados.appToken).trim()
    };
  }

  function salvar(config) {
    var dados = config || {};
    var normalizado = {
      workerUrl: normalizarUrl(dados.workerUrl),
      appToken: String(dados.appToken == null ? '' : dados.appToken).trim()
    };

    var store = armazenamento();
    if (store) {
      try {
        store.setItem(CHAVE, JSON.stringify(normalizado));
      } catch (erro) {
        throw new Error('Não foi possível salvar a configuração de leitura neste aparelho.');
      }
    }
    return normalizado;
  }

  function limpar() {
    var store = armazenamento();
    if (!store) return;
    try {
      store.removeItem(CHAVE);
    } catch (erro) {
      // Sem consequência prática: a próxima leitura volta aos valores vazios.
    }
  }

  function temConfiguracao(config) {
    var dados = config || carregar();
    return Boolean(dados.workerUrl && dados.appToken);
  }

  function construirUrl(endpoint) {
    var config = carregar();
    return construirUrlComBase(config.workerUrl, endpoint);
  }

  function construirUrlComBase(base, endpoint) {
    var caminho = String(endpoint == null ? '' : endpoint).trim();
    if (!caminho) return normalizarUrl(base);
    if (/^https?:\/\//i.test(caminho)) return caminho;

    var raiz = normalizarUrl(base);
    if (!raiz) return '';
    if (caminho.charAt(0) !== '/') caminho = '/' + caminho;
    return raiz + caminho;
  }

  function isOnline() {
    try {
      if (typeof navigator !== 'undefined' && 'onLine' in navigator) return Boolean(navigator.onLine);
    } catch (erro) {
      // Sem navigator (Node/CI): assume online.
    }
    return true;
  }

  return {
    CHAVE: CHAVE,
    CAMINHOS: CAMINHOS,
    normalizarUrl: normalizarUrl,
    urlValida: urlValida,
    carregar: carregar,
    salvar: salvar,
    limpar: limpar,
    temConfiguracao: temConfiguracao,
    construirUrl: construirUrl,
    construirUrlComBase: construirUrlComBase,
    isOnline: isOnline
  };
});
