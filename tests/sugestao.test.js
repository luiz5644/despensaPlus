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

test('exemplo do enunciado: 10 arroz e 10 feijão', () => {
  const compras = [
    compra('mensal-out', '2026-10-05', 'mensal', [
      { nome: 'Arroz', quantidade: 10, valorUnitario: 5 },
      { nome: 'Feijão', quantidade: 5, valorUnitario: 8 }
    ]),
    compra('avulsa-out', '2026-10-20', 'avulsa', [
      { nome: 'Feijão', quantidade: 5, valorUnitario: 9 }
    ])
  ];

  const resultado = sugestao.calcularSugestao(compras, '2026-11-15');

  assert.equal(resultado.referencia, '2026-10');
  assert.equal(resultado.baseMesAnterior, true);
  assert.equal(resultado.fallback, false);
  assert.equal(resultado.itens.length, 2);

  const arroz = resultado.itens.find((item) => item.nome === 'Arroz');
  const feijao = resultado.itens.find((item) => item.nome === 'Feijão');

  assert.equal(arroz.quantidade, 10);
  assert.equal(feijao.quantidade, 10, 'mensal (5) + avulsa (5) = 10 feijão');

  // O feijão foi comprado por último na avulsa do dia 20/10, a R$ 9,00.
  assert.equal(feijao.valorUnitario, 9);
  assert.equal(arroz.valorUnitario, 5);
  assert.equal(resultado.total, 140);

  console.log('\nSugestão para 2026-11 (base 2026-10):');
  resultado.itens.forEach((item) => {
    console.log(
      `- ${item.nome}: ${utils.formatarQuantidade(item.quantidade)} x ` +
      `${utils.formatarMoeda(item.valorUnitario)} = ${utils.formatarMoeda(item.subtotal)}`
    );
  });
  console.log(`Total estimado: ${utils.formatarMoeda(resultado.total)}\n`);
});

test('mês anterior sem dados usa o mês mais recente com compras', () => {
  const compras = [
    compra('set', '2026-09-10', 'mensal', [
      { nome: 'Café', quantidade: 2, valorUnitario: 18.5 }
    ])
  ];

  const resultado = sugestao.calcularSugestao(compras, '2026-11-15');

  assert.equal(resultado.referencia, '2026-09');
  assert.equal(resultado.baseMesAnterior, false);
  assert.equal(resultado.fallback, true);
  assert.equal(resultado.itens.length, 1);
  assert.equal(resultado.itens[0].nome, 'Café');
  assert.equal(resultado.itens[0].quantidade, 2);
  assert.equal(resultado.total, 37);
});

test('nomes com acento e sem acento são somados como o mesmo produto', () => {
  const compras = [
    compra('a', '2026-10-01', 'mensal', [
      { nome: 'Feijão', quantidade: 4, valorUnitario: 7 }
    ]),
    compra('b', '2026-10-11', 'avulsa', [
      { nome: 'feijao', quantidade: 3, valorUnitario: 7.5 }
    ])
  ];

  const resultado = sugestao.calcularSugestao(compras, '2026-11-01');
  assert.equal(resultado.itens.length, 1);
  assert.equal(resultado.itens[0].quantidade, 7);
  assert.equal(resultado.itens[0].valorUnitario, 7.5);
});

test('comparação com o mês anterior calcula diferença e percentual', () => {
  const compras = [
    compra('set', '2026-09-10', 'mensal', [
      { nome: 'Arroz', quantidade: 2, valorUnitario: 10 }
    ]),
    compra('out', '2026-10-10', 'mensal', [
      { nome: 'Arroz', quantidade: 14, valorUnitario: 10 }
    ])
  ];

  const comparacao = sugestao.compararMes(compras, '2026-10');
  assert.equal(comparacao.totalAtual, 140);
  assert.equal(comparacao.totalAnterior, 20);
  assert.equal(comparacao.diferenca, 120);
  assert.equal(comparacao.percentual, 600);
  assert.equal(comparacao.temDadosAnteriores, true);
});

test('resumo mensal separa compras mensais e avulsas', () => {
  const compras = [
    compra('m', '2026-10-05', 'mensal', [
      { nome: 'Arroz', quantidade: 10, valorUnitario: 5 }
    ]),
    compra('a', '2026-10-20', 'avulsa', [
      { nome: 'Feijão', quantidade: 5, valorUnitario: 8 }
    ])
  ];

  const resumo = sugestao.resumoMes(compras, '2026-10');
  assert.equal(resumo.qtdCompras, 2);
  assert.equal(resumo.qtdItens, 2);
  assert.equal(resumo.totalMensal, 50);
  assert.equal(resumo.totalAvulsa, 40);
  assert.equal(resumo.total, 90);
});
