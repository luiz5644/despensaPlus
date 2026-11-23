/*
 * despensaPlus - inicialização e navegação
 */
(function (D) {
  'use strict';

  var app = document.getElementById('app');
  var nav = document.getElementById('nav');

  if (D.teclado) {
    D.tecladoApp = D.teclado.criar();
    D.tecladoApp.iniciar();
  }

  function rotaAtual() {
    var bruto = (window.location.hash || '#/inicio').replace(/^#\/?/, '');
    var partes = bruto.split('/').filter(Boolean).map(function (parte) {
      try {
        return decodeURIComponent(parte);
      } catch (erro) {
        return parte;
      }
    });
    return {
      nome: partes[0] || 'inicio',
      params: partes.slice(1)
    };
  }

  function navegar(hash) {
    if (window.location.hash === hash) {
      render();
    } else {
      window.location.hash = hash;
    }
  }

  function atualizarNav(nomeAtivo) {
    if (!nav) return;
    nav.querySelectorAll('[data-nav]').forEach(function (link) {
      var ativo = link.getAttribute('data-nav') === nomeAtivo;
      link.classList.toggle('nav-item--ativo', ativo);
      if (ativo) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function render() {
    var rota = rotaAtual();
    var tela = null;
    var navAtivo = rota.nome;

    if (rota.nome === 'historico' && rota.params[0]) {
      tela = D.telas.mes;
      navAtivo = 'historico';
    } else if (rota.nome === 'compra' && rota.params[0] === 'revisao-nota') {
      tela = D.telas['revisao-nota'];
      navAtivo = 'compra';
    } else if (rota.nome === 'compra') {
      tela = D.telas.compra;
      navAtivo = 'compra';
    } else {
      tela = D.telas[rota.nome];
    }

    if (!tela) {
      window.location.hash = '#/inicio';
      return;
    }

    app.innerHTML = '';

    try {
      tela.render(app, {
        params: rota.params,
        navegar: navegar,
        recarregar: render
      });
    } catch (erro) {
      console.error('despensaPlus: erro ao renderizar a tela.', erro);
      app.innerHTML = '<section class="tela">' +
        '<div class="vazio">' +
          '<h2>Algo deu errado</h2>' +
          '<p>Não foi possível abrir esta tela. Volte ao início e tente novamente.</p>' +
          '<a class="botao botao--secundario" href="#/inicio">Voltar ao início</a>' +
        '</div>' +
      '</section>';
    }

    atualizarNav(navAtivo);
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);

  if (!window.location.hash) {
    window.history.replaceState(null, '', '#/inicio');
  }

  render();

  var splash = document.getElementById('splash');
  if (splash) {
    setTimeout(function () {
      splash.classList.add('splash--saiu');
      setTimeout(function () {
        if (splash.parentNode) splash.parentNode.removeChild(splash);
      }, 600);
    }, 450);
  }
})(window.Despensa);
