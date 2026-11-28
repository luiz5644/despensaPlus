'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const utils = require('../www/js/utils.js');
const etiqueta = require('../www/js/etiqueta.js');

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

test('1. Preço de etiqueta em pt-BR é interpretado corretamente', () => {
  assert.equal(etiqueta.parsePreco('R$ 33,69'), 33.69);
  assert.equal(etiqueta.parsePreco('21,69'), 21.69);
  assert.equal(etiqueta.parsePreco('33' + '69'), 33.69);
  assert.equal(etiqueta.parsePreco('33', '69'), 33.69);
  assert.equal(etiqueta.parsePreco('1.234,56'), 1234.56);
  assert.equal(etiqueta.parsePreco(''), null);
  assert.equal(etiqueta.parsePreco('sem preço'), null);
});

test('2. Dígito verificador de EAN-13 é validado', () => {
  assert.equal(etiqueta.validarEan('7891000325896'), true);
  assert.equal(etiqueta.validarEan('7896051169253'), true);
  assert.equal(etiqueta.validarEan('7891000325897'), false);
  assert.equal(etiqueta.validarEan('123'), false);

  const valido = etiqueta.normalizarCodigoBarras('7891000325896');
  assert.equal(valido.codigo, '7891000325896');
  assert.equal(valido.confiavel, true);

  const invalido = etiqueta.normalizarCodigoBarras('7891000325897');
  assert.equal(invalido.codigo, null);
  assert.equal(invalido.confiavel, false);
});

test('3. Normaliza etiqueta de arroz com promoção, EAN e data', () => {
  const normalizada = etiqueta.normalizarResposta({
    nome_etiqueta: 'ARROZ TIO JOAO 5KG',
    nome_sugerido: 'Arroz Tio João 5kg',
    marca: 'Tio João',
    embalagem: '5kg',
    preco: 'R$ 33,69',
    unidade_preco: 'UN',
    preco_promocional: '29,90',
    codigo_barras: '7891000325896',
    codigo_interno: '001234',
    data_etiqueta: '27/11/2026'
  });

  assert.equal(normalizada.nome_etiqueta, 'ARROZ TIO JOAO 5KG');
  assert.equal(normalizada.nome_sugerido, 'Arroz Tio João 5kg');
  assert.equal(normalizada.marca, 'Tio João');
  assert.equal(normalizada.embalagem, '5kg');
  assert.equal(normalizada.preco, 33.69);
  assert.equal(normalizada.preco_promocional, 29.90);
  assert.equal(normalizada.unidade_preco, 'un');
  assert.equal(normalizada.codigo_barras, '7891000325896');
  assert.equal(normalizada.codigo_barras_confiavel, true);
  assert.equal(normalizada.codigo_interno, '001234');
  assert.equal(normalizada.data_etiqueta, '2026-11-27');
});

test('4. Normaliza etiqueta por kg e invalida EAN com dígito trocado', () => {
  const normalizada = etiqueta.normalizarResposta({
    nome_etiqueta: 'BANANA PRATA',
    preco: '21,69',
    unidade_preco: 'R$/KG',
    codigo_barras: '7891000325897',
    data_etiqueta: '27/11/2026'
  });

  assert.equal(normalizada.nome_etiqueta, 'BANANA PRATA');
  assert.equal(normalizada.nome_sugerido, 'BANANA PRATA');
  assert.equal(normalizada.preco, 21.69);
  assert.equal(normalizada.unidade_preco, 'kg');
  assert.equal(normalizada.codigo_barras, null);
  assert.equal(normalizada.codigo_barras_confiavel, false);
  assert.equal(normalizada.data_etiqueta, '2026-11-27');
});

test('5. Etiqueta é convertida em item de compra com o preço promocional', () => {
  const normalizada = etiqueta.normalizarResposta({
    nome_sugerido: 'Arroz Tio João 5kg',
    preco: '33,69',
    preco_promocional: '29,90'
  });

  assert.deepEqual(etiqueta.paraItem(normalizada, { quantidade: 2 }), {
    produtoId: null,
    nome: 'Arroz Tio João 5kg',
    quantidade: 2,
    valorUnitario: 29.90
  });
});

test('6. Leitura seguinte vincula o produto pelo EAN e, sem EAN, pelo nome', () => {
  const storage = carregarStorage();
  const arroz = storage.garantirProduto('Arroz Tio João 5kg', '7891000325896');

  const comEan = etiqueta.normalizarResposta({
    nome_sugerido: 'ARROZ 5KG',
    codigo_barras: '7891000325896'
  });
  const vinculoEan = etiqueta.sugerirProduto(comEan, storage);
  assert.ok(vinculoEan.produto);
  assert.equal(vinculoEan.produto.id, arroz.id);
  assert.equal(vinculoEan.origem, 'ean');

  const semEan = etiqueta.normalizarResposta({
    nome_sugerido: 'Arroz Tio João 5kg'
  });
  const vinculoNome = etiqueta.sugerirProduto(semEan, storage);
  assert.ok(vinculoNome.produto);
  assert.equal(vinculoNome.produto.id, arroz.id);
});

test('7. Backup antigo sem ean importa e o campo opcional é preservado na exportação', () => {
  const storage = carregarStorage();

  const backupAntigo = {
    versao: 1,
    produtos: [{ id: 'p1', nome: 'Café', chave: 'cafe' }],
    compras: [
      {
        id: 'c1',
        data: '2026-10-10',
        tipo: 'mensal',
        itens: [{ id: 'i1', nome: 'Café', quantidade: 1, valorUnitario: 18.00 }]
      }
    ]
  };

  storage.importar(JSON.stringify(backupAntigo));
  const cafe = storage.listarProdutos().find((produto) => produto.id === 'p1');
  assert.ok(cafe);
  assert.equal(cafe.ean, null);

  storage.definirEanProduto('p1', '7891000325896');
  const exportado = JSON.parse(storage.exportar());
  const cafeExportado = exportado.produtos.find((produto) => produto.id === 'p1');
  assert.equal(cafeExportado.ean, '7891000325896');
});

test('8. Aviso discreto quando o preço lido é muito diferente do último pago', () => {
  const compras = [
    {
      data: '2026-10-01',
      criadoEm: '2026-10-01T10:00:00.000Z',
      itens: [{ nome: 'Arroz Tio João 5kg', quantidade: 1, valorUnitario: 20.00 }]
    }
  ];

  assert.equal(etiqueta.ultimoPrecoPago(compras, 'Arroz Tio João 5kg'), 20.00);
  assert.equal(etiqueta.precoMuitoDiferente(33.69, 20.00), true);
  assert.equal(etiqueta.precoMuitoDiferente(21.00, 20.00), false);
});
