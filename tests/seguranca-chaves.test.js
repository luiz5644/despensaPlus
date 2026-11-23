'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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

test('5. Backup antigo sem apelidos e sem sobras importa sem erros e preserva dados', () => {
  const storage = carregarStorage();

  const backupAntigoV1 = {
    versao: 1,
    produtos: [{ id: 'p1', nome: 'Café', chave: 'cafe' }],
    compras: [
      {
        id: 'c1',
        data: '2026-10-10',
        tipo: 'mensal',
        itens: [{ id: 'i1', nome: 'Café', quantidade: 2, valorUnitario: 18.00 }]
      }
    ]
  };

  const resultado = storage.importar(JSON.stringify(backupAntigoV1));
  assert.equal(resultado.compras, 1);
  assert.equal(resultado.produtos, 1);
  assert.equal(resultado.apelidos, 0);

  const comprasSalvas = storage.listarCompras();
  assert.equal(comprasSalvas.length, 1);
  assert.equal(comprasSalvas[0].itens[0].nome, 'Café');

  // Adiciona apelido e garante que a exportação nova inclui os apelidos
  storage.salvarApelido('CAFE PILAO 500G', 'p1', 'Café');
  const backupNovo = JSON.parse(storage.exportar());
  assert.ok(Array.isArray(backupNovo.apelidos));
  assert.equal(backupNovo.apelidos.length, 1);
  assert.equal(backupNovo.apelidos[0].textoCupom, 'CAFE PILAO 500G');
});

test('6. Nenhuma chave de API ou segredo sensível aparece no código do app ou repositório', () => {
  const raizRepo = path.join(__dirname, '..');
  const pastasParaVerificar = ['www', 'worker', 'android/app/src/main'];

  const regexChaves = /(nvapi-[a-zA-Z0-9_-]{20,}|sk-[a-zA-Z0-9_-]{20,}|NVIDIA_API_KEY\s*=\s*['"][^'"]+['"])/i;

  function verificarDiretorio(dir) {
    if (!fs.existsSync(dir)) return;
    const itens = fs.readdirSync(dir, { withFileTypes: true });

    for (const item of itens) {
      const caminhoCompleto = path.join(dir, item.name);
      if (item.isDirectory()) {
        if (item.name !== 'node_modules' && item.name !== '.git' && item.name !== '.gradle' && item.name !== 'build') {
          verificarDiretorio(caminhoCompleto);
        }
      } else if (/\.(js|json|html|xml|toml|md)$/i.test(item.name)) {
        const conteudo = fs.readFileSync(caminhoCompleto, 'utf8');
        const match = conteudo.match(regexChaves);
        assert.equal(
          match,
          null,
          `Encontrada chave sensível em ${caminhoCompleto}: ${match && match[0]}`
        );
      }
    }
  }

  pastasParaVerificar.forEach((pasta) => {
    verificarDiretorio(path.join(raizRepo, pasta));
  });
});
