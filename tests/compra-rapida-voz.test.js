const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const utils = require('../www/js/utils.js');

const contexto = { window: { Despensa: { utils } } };
vm.runInNewContext(fs.readFileSync(require.resolve('../www/js/compra-rapida.js'), 'utf8'), contexto);
const voz = contexto.window.Despensa.compraRapida;

test('aceita quantidade antes do produto e preço em reais', () => {
  const item = voz.interpretar('uma muçarela, oito reais', []);
  assert.equal(item.nome, 'Muçarela');
  assert.equal(item.quantidade, 1);
  assert.equal(item.valorUnitario, 8);
});

test('reconhece grafias comuns de muçarela no histórico', () => {
  const item = voz.interpretar('duas mozzarelas oito reais', []);
  assert.equal(item.quantidade, 2);
  assert.equal(item.valorUnitario, 8);
  const conhecido = voz.interpretar('mussarela oito reais', [{ nome: 'Muçarela', chave: 'mucarela', preco: 7 }]);
  assert.equal(conhecido.nome, 'Muçarela');
});

test('interpreta reais e centavos e preserva dezenas', () => {
  assert.equal(voz.interpretar('leite dois por cinco reais e cinquenta centavos', []).valorUnitario, 5.5);
  assert.equal(voz.interpretar('arroz dois por vinte e cinco reais', []).valorUnitario, 25);
  assert.equal(voz.interpretar('leite três por cinco e cinquenta', []).valorUnitario, 5.5);
});

test('interpreta preço decimal falado pelo serviço como número', () => {
  const item = voz.interpretar('café 8,50', []);
  assert.equal(item.nome, 'Café');
  assert.equal(item.quantidade, 1);
  assert.equal(item.valorUnitario, 8.5);
});

test('prioriza alternativa com produto conhecido e preço explícito', () => {
  const melhor = voz.melhorAlternativa(['mussarela', 'mussarela oito reais'], [
    { nome: 'Muçarela', chave: 'mucarela', preco: 7 }
  ]);
  assert.equal(melhor.dados.nome, 'Muçarela');
  assert.equal(melhor.dados.valorUnitario, 8);
});
