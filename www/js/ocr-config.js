/*
 * despensaPlus - Configurações do serviço de OCR (Cloudflare Worker)
 *
 * O token no app é uma barreira básica de proteção compartilhada com o Worker.
 * A chave da NVIDIA (NVIDIA_API_KEY) fica 100% segura como secret no Cloudflare Worker
 * e NUNCA é colocada neste arquivo nem no aplicativo.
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

  return {
    // Altere para a URL do seu Worker publicado na Cloudflare
    workerUrl: 'https://despensaplus-ocr.workers.dev/api/ocr-nota',
    // Token configurado no Worker via: wrangler secret put APP_TOKEN
    appToken: 'despensa-plus-secret-token'
  };
});
