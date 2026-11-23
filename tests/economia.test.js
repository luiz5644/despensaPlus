'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const utils = require('../www/js/utils.js');
const sugestao = require('../www/js/sugestao.js');
const economia = require('../www/js/economia.js');

function compra(id, data, tipo, itens) {
  return {
    id,
    data,
    tipo,
    criadoEm: data + 'T12:00:00.000Z',
    itens: itens.map((item, indice) => ({
      id: id + '-i' + indice,
      nome: item.nome,
      unidade: item.unidade || 'un',
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario
    }))
  };
}

function sobra(nome, quantidade) {
  return {
    id: 'sobra-' + utils.normalizar(nome),
    nome,
    chave: utils.normalizar(nome),
    quantidade,
    data: '2026-11-10',
    status: 'ativa',
    mesReferencia: null
  };
}

test('4. Cálculo de economia com dados de exemplo do enunciado', () => {
  // Histórico com compra mais antiga onde o arroz custou R$ 4,50 (menor preço histórico)
  // E compra do mês anterior (outubro) de 10 arroz a R$ 5,00.
  const compras = [
    compra('c-antiga', '2026-09-01', 'mensal', [
      { nome: 'Arroz', quantidade: 5, valorUnitario: 4.50 }
    ]),
    compra('c-outubro', '2026-10-05', 'mensal', [
      { nome: 'Arroz', quantidade: 10, valorUnitario: 5.00 }
    ])
  ];

  // Sobra de 3 arroz
  const sobrasAtivas = [sobra('Arroz', 3)];

  // Cálculo da sugestão para novembro (mês-base outubro: comprou 10, sobrou 3 -> sugerido 7)
  const resSugestao = sugestao.calcularSugestao(compras, '2026-11-15', sobrasAtivas);
  assert.equal(resSugestao.itens.length, 1);
  assert.equal(resSugestao.itens[0].nome, 'Arroz');
  assert.equal(resSugestao.itens[0].quantidade, 7);
  assert.equal(resSugestao.itens[0].valorUnitario, 5.00);

  // Executa o cálculo consolidado do painel de economia
  const painel = economia.calcularPainelEconomia(compras, sobrasAtivas, '2026-11-15');

  // A economia por sobras deve ser 3 x R$ 5,00 = R$ 15,00
  assert.equal(
    painel.economiaSobras.total,
    15.00,
    'Economia por sobras deve ser 3 x R$ 5,00 = R$ 15,00'
  );

  // A economia por preço sobre as 7 sugeridas deve ser 7 x (5,00 - 4,50) = R$ 3,50
  assert.equal(
    painel.economiaPreco.total,
    3.50,
    'Economia por preço sobre as 7 unidades sugeridas deve ser R$ 3,50'
  );

  // Total potencial de economia estimado
  assert.equal(painel.totalPotencial, 18.50);
});

test('Economia: comparação de preço médio entre compras mensais e avulsas', () => {
  const compras = [
    compra('c-mensal', '2026-10-01', 'mensal', [
      { nome: 'Feijão', quantidade: 4, valorUnitario: 7.00 }
    ]),
    compra('c-avulsa', '2026-10-15', 'avulsa', [
      { nome: 'Feijão', quantidade: 2, valorUnitario: 8.50 }
    ])
  ];

  const comparacao = economia.compararMensalVsAvulsa(compras);
  assert.equal(comparacao.length, 1);
  assert.equal(comparacao[0].nome, 'Feijão');
  assert.equal(comparacao[0].mediaMensal, 7.00);
  assert.equal(comparacao[0].mediaAvulsa, 8.50);
  assert.equal(comparacao[0].diferenca, 1.50);
  assert.equal(comparacao[0].maisCaroNaAvulsa, true);
});
