'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const codigoWorker = fs.readFileSync(path.join(raiz, 'worker', 'index.js'), 'utf8');
const configuracaoWorker = fs.readFileSync(path.join(raiz, 'worker', 'wrangler.toml'), 'utf8');

test('11. Worker expõe as rotas de saúde, nota e etiqueta sem token padrão', () => {
  assert.match(codigoWorker, /\/health/);
  assert.match(codigoWorker, /\/api\/ocr-nota/);
  assert.match(codigoWorker, /\/api\/ocr-etiqueta/);
  assert.match(codigoWorker, /X-App-Token/i);

  // O Worker não pode voltar a aceitar um token fixo embutido no código.
  assert.doesNotMatch(codigoWorker, /despensa-plus-secret-token/);
  assert.doesNotMatch(codigoWorker, /env\.APP_TOKEN\s*\|\|/);
});

test('12. Worker usa modelo principal configurável e mantém o modelo reserva de visão', () => {
  assert.match(codigoWorker, /NVIDIA_MODEL_FALLBACK/);
  assert.match(codigoWorker, /meta\/llama-3\.2-11b-vision-instruct/);
  assert.match(codigoWorker, /\/v1\/models/);
  assert.match(configuracaoWorker, /NVIDIA_MODEL_FALLBACK/);
});
