'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const utils = require('../www/js/utils.js');

function criarLocalStorage() {
  const mapa = new Map();
  return {
    getItem: (chave) => (mapa.has(chave) ? mapa.get(chave) : null),
    setItem: (chave, valor) => { mapa.set(chave, String(valor)); },
    removeItem: (chave) => { mapa.delete(chave); },
    clear: () => { mapa.clear(); }
  };
}

function carregarStorage() {
  global.localStorage = criarLocalStorage();
  global.Despensa = { utils };
  delete require.cache[require.resolve('../www/js/storage.js')];
  require('../www/js/storage.js');
  return global.Despensa.storage;
}

test('9. Configuração do Worker fica separada e não entra no backup', () => {
  const storage = carregarStorage();
  const config = require('../www/js/ocr-config.js');

  assert.deepEqual(config.carregar(), { workerUrl: '', appToken: '' });

  const salvo = config.salvar({
    workerUrl: 'https://meu-worker.workers.dev/api/ocr-nota',
    appToken: 'segredo-local'
  });

  assert.equal(salvo.workerUrl, 'https://meu-worker.workers.dev');
  assert.equal(config.carregar().appToken, 'segredo-local');
  assert.equal(config.construirUrl('/health'), 'https://meu-worker.workers.dev/health');
  assert.equal(
    config.construirUrl('/api/ocr-etiqueta'),
    'https://meu-worker.workers.dev/api/ocr-etiqueta'
  );

  const backup = storage.exportar();
  assert.equal(backup.includes('segredo-local'), false);
  assert.equal(backup.includes('workers.dev'), false);

  config.limpar();
  assert.deepEqual(config.carregar(), { workerUrl: '', appToken: '' });
});

test('10. URL do Worker é validada e normalizada', () => {
  const config = require('../www/js/ocr-config.js');

  assert.equal(config.urlValida('https://meu-worker.workers.dev'), true);
  assert.equal(config.urlValida('http://localhost:8787'), true);
  assert.equal(config.urlValida('meu-worker.workers.dev'), false);
  assert.equal(
    config.normalizarUrl('https://meu-worker.workers.dev/api/ocr-etiqueta/'),
    'https://meu-worker.workers.dev'
  );
});
