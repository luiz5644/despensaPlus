'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const utils = require('../www/js/utils.js');
const sugestao = require('../www/js/sugestao.js');

function compra(id, data, tipo, itens) {
  return {
    id,
    data,
    tipo,
    criadoEm: data + 'T12:00:00.000Z',
    itens: itens.map((item, indice) => ({
      id: id + '-i' + indice,
      nome: item.nome,
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario
    }))
  };
}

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

function sobra(nome, quantidade, extras) {
  return Object.assign({
    id: 'sobra-' + utils.normalizar(nome),
    nome,
    chave: utils.normalizar(nome),
    quantidade,
    data: '2026-11-10',
    status: 'ativa',
    mesReferencia: null
  }, extras || {});
}

const comprasBase = [
  compra('mensal-out', '2026-10-05', 'mensal', [
    { nome: 'Arroz', quantidade: 10, valorUnitario: 5 },
    { nome: 'Feijão', quantidade: 5, valorUnitario: 8 }
  ]),
  compra('avulsa-out', '2026-10-20', 'avulsa', [
    { nome: 'Feijão', quantidade: 5, valorUnitario: 9 }
  ])
];

test('sem sobras: 10 arroz e 10 feijão', () => {
  const resultado = sugestao.calcularSugestao(comprasBase, '2026-11-15', []);

  assert.equal(resultado.referencia, '2026-10');
  assert.equal(resultado.itens.length, 2);
  assert.equal(resultado.jaTemEmCasa.length, 0);

  const arroz = resultado.itens.find((item) => item.nome === 'Arroz');
  const feijao = resultado.itens.find((item) => item.nome === 'Feijão');

  assert.equal(arroz.quantidadeComprada, 10);
  assert.equal(arroz.sobra, 0);
  assert.equal(arroz.quantidade, 10);
  assert.equal(feijao.quantidadeComprada, 10);
  assert.equal(feijao.quantidade, 10);
  assert.equal(resultado.total, 140);
});

test('sobra de 3 arroz: sugestão 7 arroz e 10 feijão', () => {
  const resultado = sugestao.calcularSugestao(
    comprasBase,
    '2026-11-15',
    [sobra('Arroz', 3)]
  );

  const arroz = resultado.itens.find((item) => item.nome === 'Arroz');
  const feijao = resultado.itens.find((item) => item.nome === 'Feijão');

  assert.equal(arroz.quantidadeComprada, 10);
  assert.equal(arroz.sobra, 3);
  assert.equal(arroz.quantidade, 7);
  assert.equal(feijao.quantidade, 10);
  assert.equal(resultado.jaTemEmCasa.length, 0);
  assert.equal(resultado.total, 7 * 5 + 10 * 9);
});

test('sobra de 10 feijão: vai para "Já tem em casa" e sai do total', () => {
  const resultado = sugestao.calcularSugestao(
    comprasBase,
    '2026-11-15',
    [sobra('Feijão', 10)]
  );

  assert.equal(resultado.itens.length, 1);
  assert.equal(resultado.itens[0].nome, 'Arroz');
  assert.equal(resultado.itens[0].quantidade, 10);

  assert.equal(resultado.jaTemEmCasa.length, 1);
  assert.equal(resultado.jaTemEmCasa[0].nome, 'Feijão');
  assert.equal(resultado.jaTemEmCasa[0].quantidadeComprada, 10);
  assert.equal(resultado.jaTemEmCasa[0].sobra, 10);
  assert.equal(resultado.jaTemEmCasa[0].quantidade, 0);

  assert.equal(resultado.total, 50, 'apenas o arroz entra no total estimado');
});

test('registrar sobra do mesmo produto soma as quantidades', () => {
  const storage = carregarStorage();

  const primeiro = storage.registrarSobra({ nome: 'Arroz', quantidade: 3, data: '2026-11-10' });
  assert.equal(primeiro.somou, false);
  assert.equal(primeiro.sobra.quantidade, 3);

  const segundo = storage.registrarSobra({ nome: 'arroz', quantidade: 2, data: '2026-11-12' });
  assert.equal(segundo.somou, true);
  assert.equal(segundo.quantidadeAnterior, 3);
  assert.equal(segundo.sobra.quantidade, 5);

  const ativas = storage.listarSobras({ status: 'ativa' });
  assert.equal(ativas.length, 1);
  assert.equal(ativas[0].nome, 'Arroz');
  assert.equal(ativas[0].quantidade, 5);
});

test('salvar compra mensal arquiva sobras e não desconta de novo', () => {
  const storage = carregarStorage();

  storage.salvarCompra(compra('out', '2026-10-05', 'mensal', [
    { nome: 'Arroz', quantidade: 10, valorUnitario: 5 }
  ]));
  storage.registrarSobra({ nome: 'Arroz', quantidade: 3, data: '2026-11-05' });

  // Antes da compra mensal de novembro, a sobra ativa desconta 3.
  let resultado = sugestao.calcularSugestao(
    storage.listarCompras(),
    '2026-11-15',
    storage.listarSobras({ status: 'ativa' })
  );
  assert.equal(resultado.itens[0].quantidade, 7);

  // A nova compra mensal arquiva a sobra ativa.
  const novembro = storage.salvarCompra(compra('nov', '2026-11-21', 'mensal', [
    { nome: 'Arroz', quantidade: 10, valorUnitario: 5 }
  ]));
  assert.equal(novembro.sobrasArquivadas, 1);
  assert.equal(storage.listarSobras({ status: 'ativa' }).length, 0);

  const arquivadas = storage.listarSobras({ status: 'arquivada' });
  assert.equal(arquivadas.length, 1);
  assert.equal(arquivadas[0].mesReferencia, '2026-11');

  // A sugestão seguinte usa novembro e não desconta a sobra arquivada outra vez.
  resultado = sugestao.calcularSugestao(
    storage.listarCompras(),
    '2026-12-15',
    storage.listarSobras({ status: 'ativa' })
  );
  assert.equal(resultado.itens[0].quantidade, 10);
  assert.equal(resultado.total, 50);
});

test('importar backup antigo sem sobras não gera erro', () => {
  const storage = carregarStorage();

  const backupAntigo = {
    versao: 1,
    produtos: [],
    compras: [compra('antiga', '2026-10-05', 'mensal', [
      { nome: 'Arroz', quantidade: 10, valorUnitario: 5 }
    ])]
  };

  const resultado = storage.importar(JSON.stringify(backupAntigo));
  assert.equal(resultado.compras, 1);
  assert.equal(resultado.sobras, 0);
  assert.deepEqual(storage.listarSobras(), []);
  assert.equal(storage.carregar().versao, 2);
});

test('exportação e importação preservam as sobras', () => {
  const storage = carregarStorage();
  storage.salvarCompra(compra('out', '2026-10-05', 'mensal', [
    { nome: 'Arroz', quantidade: 10, valorUnitario: 5 }
  ]));
  storage.registrarSobra({ nome: 'Arroz', quantidade: 3, data: '2026-11-05' });

  const backup = storage.exportar();
  const outroStorage = carregarStorage();
  const resultado = outroStorage.importar(backup);

  assert.equal(resultado.compras, 1);
  assert.equal(resultado.sobras, 1);
  assert.equal(outroStorage.listarSobras({ status: 'ativa' })[0].quantidade, 3);
});
