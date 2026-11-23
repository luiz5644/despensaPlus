/*
 * despensaPlus - controle do teclado virtual
 * Esconde as barras fixas enquanto o teclado está aberto e mantém o campo
 * focado visível. Usa o plugin @capacitor/keyboard no Android e
 * window.visualViewport como alternativa no navegador.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.teclado = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LIMITE_TECLADO = 150;

  function criar(opcoes) {
    var config = opcoes || {};
    var janela = config.window || (typeof window !== 'undefined' ? window : null);
    var doc = config.document || (typeof document !== 'undefined' ? document : null);
    var cap = config.capacitor || (janela && janela.Capacitor) || null;

    if (!janela || !doc) {
      throw new Error('O controlador de teclado precisa de window e document.');
    }

    var corpo = doc.body;
    var abertoPlugin = false;
    var abertoVisual = false;
    var pluginJaFalou = false;
    var iniciado = false;
    var limpezas = [];

    function estaAberto() {
      return pluginJaFalou ? abertoPlugin : abertoVisual;
    }

    function atualizar() {
      if (!corpo || !corpo.classList) return;
      corpo.classList.toggle('teclado-aberto', estaAberto());
    }

    function usarPlugin(aberto) {
      pluginJaFalou = true;
      abertoPlugin = Boolean(aberto);
      atualizar();
    }

    function usarVisual(aberto) {
      // Quando o plugin nativo já respondeu, ele é a fonte da verdade.
      if (pluginJaFalou) return;
      abertoVisual = Boolean(aberto);
      atualizar();
    }

    function lerVisualViewport() {
      var vv = janela.visualViewport;
      if (!vv) return;
      var alturaJanela = Number(janela.innerHeight) || 0;
      var alturaVisivel = Number(vv.height) || 0;
      usarVisual((alturaJanela - alturaVisivel) > LIMITE_TECLADO);
    }

    function aoFocar(evento) {
      var alvo = evento && evento.target;
      if (!alvo || !/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName || '')) return;

      // Espera o teclado terminar de abrir para centralizar o campo.
      janela.setTimeout(function () {
        if (typeof alvo.scrollIntoView === 'function') {
          alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }, 300);
    }

    function registrarEventoPlugin(Keyboard, nome, aberto) {
      var resultado = Keyboard.addListener(nome, function () {
        usarPlugin(aberto);
      });

      if (resultado && typeof resultado.then === 'function') {
        resultado.then(function (handle) {
          if (handle && typeof handle.remove === 'function') {
            limpezas.push(function () { handle.remove(); });
          }
        }).catch(function () {
          // Plugin indisponível: o visualViewport continua como alternativa.
        });
      } else if (resultado && typeof resultado.remove === 'function') {
        limpezas.push(function () { resultado.remove(); });
      }
    }

    function iniciar() {
      if (iniciado) return;
      iniciado = true;

      var Keyboard = cap && cap.Plugins && cap.Plugins.Keyboard;
      if (Keyboard && typeof Keyboard.addListener === 'function') {
        registrarEventoPlugin(Keyboard, 'keyboardWillShow', true);
        registrarEventoPlugin(Keyboard, 'keyboardDidShow', true);
        registrarEventoPlugin(Keyboard, 'keyboardWillHide', false);
        registrarEventoPlugin(Keyboard, 'keyboardDidHide', false);
      }

      var vv = janela.visualViewport;
      if (vv && typeof vv.addEventListener === 'function') {
        var aoRedimensionar = function () { lerVisualViewport(); };
        vv.addEventListener('resize', aoRedimensionar);
        limpezas.push(function () {
          vv.removeEventListener('resize', aoRedimensionar);
        });
        lerVisualViewport();
      }

      doc.addEventListener('focusin', aoFocar);
      limpezas.push(function () {
        doc.removeEventListener('focusin', aoFocar);
      });
    }

    function parar() {
      limpezas.forEach(function (limpar) {
        try { limpar(); } catch (erro) { /* ignora */ }
      });
      limpezas = [];
      iniciado = false;
      abertoPlugin = false;
      abertoVisual = false;
      pluginJaFalou = false;
      atualizar();
    }

    function garantirVisivel(elemento, opcoes) {
      if (!elemento || elemento.hidden || typeof elemento.scrollIntoView !== 'function') {
        return;
      }
      var cfg = opcoes || {};
      janela.setTimeout(function () {
        elemento.scrollIntoView({
          block: cfg.block || 'nearest',
          behavior: cfg.behavior || 'smooth'
        });
      }, cfg.atraso == null ? 80 : cfg.atraso);
    }

    return {
      iniciar: iniciar,
      parar: parar,
      estaAberto: estaAberto,
      garantirVisivel: garantirVisivel
    };
  }

  return {
    criar: criar,
    LIMITE_TECLADO: LIMITE_TECLADO
  };
});
