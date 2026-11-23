'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const teclado = require('../www/js/teclado.js');

function criarCorpo() {
  const classes = new Set();
  return {
    classList: {
      toggle(nome, ativo) {
        if (ativo) classes.add(nome);
        else classes.delete(nome);
      },
      contains(nome) {
        return classes.has(nome);
      }
    }
  };
}

function criarDocumento(corpo) {
  const listeners = {};
  return {
    body: corpo,
    addEventListener(tipo, fn) {
      listeners[tipo] = listeners[tipo] || [];
      listeners[tipo].push(fn);
    },
    removeEventListener(tipo, fn) {
      listeners[tipo] = (listeners[tipo] || []).filter((registro) => registro !== fn);
    },
    disparar(tipo, evento) {
      (listeners[tipo] || []).slice().forEach((fn) => fn(evento));
    }
  };
}

function criarJanela(opcoes) {
  const config = opcoes || {};
  const ouvintes = {};
  const visualViewport = {
    height: config.alturaVisual == null ? 800 : config.alturaVisual,
    addEventListener(tipo, fn) {
      ouvintes[tipo] = ouvintes[tipo] || [];
      ouvintes[tipo].push(fn);
    },
    removeEventListener(tipo, fn) {
      ouvintes[tipo] = (ouvintes[tipo] || []).filter((registro) => registro !== fn);
    },
    disparar(tipo) {
      (ouvintes[tipo] || []).slice().forEach((fn) => fn());
    }
  };

  return {
    innerHeight: config.alturaJanela == null ? 800 : config.alturaJanela,
    visualViewport,
    setTimeout(fn) {
      fn();
      return 1;
    },
    Capacitor: null
  };
}

function criarCapacitor() {
  const ouvintes = {};
  const Keyboard = {
    addListener(nome, fn) {
      ouvintes[nome] = ouvintes[nome] || [];
      ouvintes[nome].push(fn);
      return { remove() {} };
    }
  };

  return {
    capacitor: {
      isNativePlatform: () => true,
      Plugins: { Keyboard }
    },
    disparar(nome) {
      (ouvintes[nome] || []).slice().forEach((fn) => fn());
    }
  };
}

test('visualViewport esconde a barra ao abrir e mostra ao fechar', () => {
  const corpo = criarCorpo();
  const doc = criarDocumento(corpo);
  const janela = criarJanela({ alturaJanela: 800, alturaVisual: 800 });
  const controlador = teclado.criar({ window: janela, document: doc, capacitor: null });

  controlador.iniciar();
  assert.equal(corpo.classList.contains('teclado-aberto'), false);

  janela.visualViewport.height = 500;
  janela.visualViewport.disparar('resize');
  assert.equal(corpo.classList.contains('teclado-aberto'), true);

  janela.visualViewport.height = 800;
  janela.visualViewport.disparar('resize');
  assert.equal(corpo.classList.contains('teclado-aberto'), false);
});

test('eventos do plugin de teclado controlam a classe do body', () => {
  const corpo = criarCorpo();
  const doc = criarDocumento(corpo);
  const janela = criarJanela();
  const plugin = criarCapacitor();
  const controlador = teclado.criar({
    window: janela,
    document: doc,
    capacitor: plugin.capacitor
  });

  controlador.iniciar();
  assert.equal(corpo.classList.contains('teclado-aberto'), false);

  plugin.disparar('keyboardWillShow');
  assert.equal(corpo.classList.contains('teclado-aberto'), true);

  plugin.disparar('keyboardWillHide');
  assert.equal(corpo.classList.contains('teclado-aberto'), false);
});

test('foco em campo rola para o centro da tela', () => {
  const corpo = criarCorpo();
  const doc = criarDocumento(corpo);
  const janela = criarJanela();
  const controlador = teclado.criar({ window: janela, document: doc, capacitor: null });

  controlador.iniciar();

  const chamadas = [];
  const campo = {
    tagName: 'INPUT',
    scrollIntoView(opcoes) {
      chamadas.push(opcoes);
    }
  };

  doc.disparar('focusin', { target: campo });
  assert.deepEqual(chamadas, [{ block: 'center', behavior: 'smooth' }]);
});

test('garantirVisivel rola a lista de autocomplete para perto da tela', () => {
  const corpo = criarCorpo();
  const doc = criarDocumento(corpo);
  const janela = criarJanela();
  const controlador = teclado.criar({ window: janela, document: doc, capacitor: null });

  const chamadas = [];
  const lista = {
    hidden: false,
    scrollIntoView(opcoes) {
      chamadas.push(opcoes);
    }
  };

  controlador.garantirVisivel(lista);
  assert.deepEqual(chamadas, [{ block: 'nearest', behavior: 'smooth' }]);
});

test('CSS esconde nav e barra fixa quando o teclado está aberto', () => {
  const css = fs.readFileSync(
    path.join(__dirname, '..', 'www', 'css', 'styles.css'),
    'utf8'
  );

  assert.match(css, /body\.teclado-aberto \.nav\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /body\.teclado-aberto \.barra-salvar\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /body\.teclado-aberto \.app\s*\{[^}]*padding-bottom/);
  assert.match(css, /body\.teclado-aberto \.botao-salvar-inline/);
});

test('AndroidManifest usa adjustResize na activity principal', () => {
  const manifest = fs.readFileSync(
    path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    'utf8'
  );

  assert.match(manifest, /android:windowSoftInputMode="adjustResize"/);
});
