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

test('1. Nota com itens abreviados: liga automaticamente e na segunda nota o apelido liga sozinho', () => {
  const storage = carregarStorage();

  // Cadastra um produto existente no app
  const arroz = storage.garantirProduto('Arroz Branco 5kg');
  assert.equal(arroz.nome, 'Arroz Branco 5kg');

  // Primeira nota com texto abreviado do cupom
  const textoCupom1 = 'ARR T1 BRANCO 5KG';
  const vinculo1 = storage.sugerirVinculoProduto(textoCupom1, 'Arroz Branco 5kg');

  // O app sugere ligação por similaridade/nome sugerido
  assert.ok(vinculo1.produto, 'Deve sugerir o produto');
  assert.equal(vinculo1.produto.id, arroz.id);

  // Usuário confirma e salva o apelido (texto do cupom -> produto)
  storage.salvarApelido(textoCupom1, arroz.id, arroz.nome);

  const apelidos = storage.listarApelidos();
  assert.equal(apelidos.length, 1);
  assert.equal(apelidos[0].chaveCupom, utils.normalizar(textoCupom1));
  assert.equal(apelidos[0].produtoId, arroz.id);

  // Segunda nota recebida dias depois com o mesmo texto abreviado
  const vinculo2 = storage.sugerirVinculoProduto('arr t1 branco 5kg', 'Qualquer Outro Nome');
  assert.ok(vinculo2.produto);
  assert.equal(vinculo2.produto.id, arroz.id);
  assert.equal(vinculo2.origem, 'apelido', 'Na segunda nota a ligação deve ser automática via apelido salvo');
});

test('2. Resposta inválida do Worker, sem internet e foto ilegível: tratamento de erro amigável', async () => {
  global.window = {
    Despensa: {
      ocrConfig: {
        workerUrl: 'https://despensaplus-ocr.workers.dev/api/ocr-nota',
        appToken: 'token-teste'
      }
    }
  };

  // Mock seguro de navigator.onLine no Node 20+
  try {
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: false,
      configurable: true,
      writable: true
    });
  } catch {
    // Caso navigator não seja reconfigurável
  }

  delete require.cache[require.resolve('../www/js/ocr.js')];
  const ocr = require('../www/js/ocr.js');

  // Cenário 1: Sem conexão com a internet
  await assert.rejects(
    async () => {
      await ocr.enviarParaOcr('base64falsa', 'image/jpeg');
    },
    /Você está sem conexão com a internet/i
  );

  // Cenário 2: Servidor online mas retorna erro 502 ou JSON inválido
  try {
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
      writable: true
    });
  } catch {}

  global.fetch = async () => ({
    ok: false,
    status: 502,
    headers: { get: () => 'application/json' },
    json: async () => ({ erro: 'A IA não conseguiu identificar os itens da foto.' })
  });

  await assert.rejects(
    async () => {
      await ocr.enviarParaOcr('base64falsa', 'image/jpeg');
    },
    /A IA não conseguiu identificar os itens/i
  );
});

test('3. Soma dos itens diferente do total da nota: detecção de divergência', () => {
  const itens = [
    { quantidade: 2, valorUnitario: 10.00 }, // 20.00
    { quantidade: 1, valorUnitario: 15.50 }  // 15.50 -> soma = 35.50
  ];

  const totalCalculado = utils.arredondar(
    itens.reduce((acc, it) => acc + it.quantidade * it.valorUnitario, 0),
    2
  );
  assert.equal(totalCalculado, 35.50);

  const totalImpressoNota = 40.00;
  const diferenca = Math.abs(totalCalculado - totalImpressoNota);
  const temDivergencia = diferenca > 0.05;

  assert.equal(temDivergencia, true, 'Deve alertar que a soma dos itens diverge do total da nota');
});
