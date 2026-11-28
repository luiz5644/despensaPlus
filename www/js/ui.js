/*
 * despensaPlus - componentes de interface reutilizáveis
 */
(function (root) {
  'use strict';

  var D = root.Despensa;
  var utils = D.utils;

  function svg(conteudo) {
    return '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true" focusable="false">' + conteudo + '</svg>';
  }

  var ICONES = {
    inicio: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
    historico: svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4.5V9h4.5"/><path d="M12 7.5V12l3 2"/>'),
    mais: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
    sugestao: svg('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/>'),
    config: svg('<path d="M4 6h9"/><path d="M17 6h3"/><path d="M4 12h3"/><path d="M11 12h9"/><path d="M4 18h11"/><path d="M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
    voltar: svg('<path d="M15 18l-6-6 6-6"/>'),
    lixeira: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5"/><path d="M14 11v5"/>'),
    editar: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    sacola: svg('<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
    sobras: svg('<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5Z"/><path d="M3 7.5 12 12l9-4.5"/><path d="M12 12v9"/>'),
    seta: svg('<path d="M9 18l6-6-6-6"/>'),
    baixar: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
    subir: svg('<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>'),
    copiar: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    alerta: svg('<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z"/>'),
    calendario: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4"/><path d="M8 3v4"/><path d="M3 10h18"/>'),
    tendencia: svg('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>'),
    fechar: svg('<path d="M18 6 6 18"/><path d="M6 6l12 12"/>'),
    camera: svg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
    etiqueta: svg('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.2"/>'),
    economia: svg('<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'),
    sparkles: svg('<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>')
  };

  function icone(nome) {
    return ICONES[nome] || '';
  }

  function toast(mensagem, tipo) {
    var elemento = document.getElementById('toast');
    if (!elemento) return;
    elemento.textContent = mensagem;
    elemento.className = 'toast toast--visivel' + (tipo === 'erro' ? ' toast--erro' : '');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      elemento.classList.remove('toast--visivel');
    }, 3000);
  }

  function confirmar(opcoes) {
    var config = opcoes || {};
    return new Promise(function (resolver) {
      var root = document.getElementById('modal-root');
      var focoAnterior = document.activeElement;

      root.innerHTML =
        '<div class="modal-fundo" data-fundo>' +
          '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">' +
            '<h2 id="modal-titulo">' + utils.escapeHtml(config.titulo || 'Confirmar') + '</h2>' +
            '<p>' + utils.escapeHtml(config.mensagem || '') + '</p>' +
            '<div class="modal__acoes">' +
              '<button type="button" class="botao botao--secundario" data-acao="cancelar">' +
                utils.escapeHtml(config.textoCancelar || 'Cancelar') +
              '</button>' +
              '<button type="button" class="botao ' + (config.perigoso ? 'botao--perigo' : 'botao--primario') +
                '" data-acao="confirmar">' +
                utils.escapeHtml(config.textoConfirmar || 'Confirmar') +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      var fundo = root.querySelector('[data-fundo]');
      var botaoConfirmar = root.querySelector('[data-acao="confirmar"]');

      function fechar(resultado) {
        document.removeEventListener('keydown', aoTeclar);
        root.innerHTML = '';
        if (focoAnterior && typeof focoAnterior.focus === 'function') {
          try { focoAnterior.focus(); } catch (erro) { /* ignora */ }
        }
        resolver(resultado);
      }

      function aoTeclar(evento) {
        if (evento.key === 'Escape') {
          evento.preventDefault();
          fechar(false);
        }
      }

      root.querySelector('[data-acao="cancelar"]').addEventListener('click', function () {
        fechar(false);
      });
      botaoConfirmar.addEventListener('click', function () {
        fechar(true);
      });
      fundo.addEventListener('click', function (evento) {
        if (evento.target === fundo) fechar(false);
      });
      document.addEventListener('keydown', aoTeclar);
      if (botaoConfirmar) botaoConfirmar.focus();
    });
  }

  function abrirModal(titulo, corpoHtml) {
    var root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="modal-fundo" data-fundo>' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-titulo">' +
          '<div class="modal__topo">' +
            '<h2 id="modal-titulo">' + utils.escapeHtml(titulo) + '</h2>' +
            '<button type="button" class="botao-icone" data-fechar aria-label="Fechar">' +
              icone('fechar') +
            '</button>' +
          '</div>' +
          '<div class="modal__corpo">' + corpoHtml + '</div>' +
        '</div>' +
      '</div>';

    var fundo = root.querySelector('[data-fundo]');

    function fechar() {
      document.removeEventListener('keydown', aoTeclar);
      root.innerHTML = '';
    }

    function aoTeclar(evento) {
      if (evento.key === 'Escape') fechar();
    }

    root.querySelector('[data-fechar]').addEventListener('click', fechar);
    fundo.addEventListener('click', function (evento) {
      if (evento.target === fundo) fechar();
    });
    document.addEventListener('keydown', aoTeclar);

    return {
      fechar: fechar,
      elemento: root.querySelector('.modal'),
      corpo: root.querySelector('.modal__corpo')
    };
  }

  function baixarArquivo(nome, conteudo, tipoMime) {
    var tipo = (tipoMime || 'application/json') + ';charset=utf-8';
    var blob = new Blob([conteudo], { type: tipo });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);
  }

  async function copiarTexto(texto) {
    try {
      if (navigator.clipboard && root.isSecureContext) {
        await navigator.clipboard.writeText(texto);
        return true;
      }
    } catch (erro) {
      // Tenta o método antigo abaixo.
    }

    try {
      var area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, texto.length);
      var copiou = document.execCommand('copy');
      area.remove();
      return copiou;
    } catch (erro) {
      return false;
    }
  }

  function cabecalho(titulo, subtitulo, voltarHash, acaoHtml) {
    var voltar = voltarHash
      ? '<a class="botao-icone" href="' + voltarHash + '" aria-label="Voltar">' + icone('voltar') + '</a>'
      : '';
    return '<header class="topo' + (voltarHash ? ' topo--interna' : '') + '">' +
      voltar +
      '<div class="topo__texto">' +
        (subtitulo ? '<p class="topo__ola">' + utils.escapeHtml(subtitulo) + '</p>' : '') +
        '<h1 class="topo__titulo">' + utils.escapeHtml(titulo) + '</h1>' +
      '</div>' +
      (acaoHtml || '') +
    '</header>';
  }

  function badgeTipo(tipo) {
    var avulsa = tipo === 'avulsa';
    return '<span class="badge ' + (avulsa ? 'badge--avulsa' : 'badge--mensal') + '">' +
      (avulsa ? 'Avulsa' : 'Mensal') +
    '</span>';
  }

  function vazio(opcoes) {
    var config = opcoes || {};
    return '<div class="vazio">' +
      '<div class="vazio__icone">' + icone(config.icone || 'sacola') + '</div>' +
      '<h2>' + utils.escapeHtml(config.titulo || 'Nada por aqui') + '</h2>' +
      '<p>' + utils.escapeHtml(config.texto || '') + '</p>' +
      (config.acaoHtml || '') +
    '</div>';
  }

  function mostrarCarregando(mensagem) {
    var root = document.getElementById('modal-root');
    var id = 'loading-' + Date.now();
    var overlay = document.createElement('div');
    overlay.className = 'modal-fundo modal-fundo--loading';
    overlay.id = id;
    overlay.innerHTML =
      '<div class="modal modal--loading" role="alert" aria-busy="true">' +
        '<div class="spinner"></div>' +
        '<p class="loading-texto">' + utils.escapeHtml(mensagem || 'Carregando...') + '</p>' +
      '</div>';
    root.appendChild(overlay);

    return {
      fechar: function () {
        if (overlay && overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
      },
      atualizarTexto: function (novoTexto) {
        var p = overlay.querySelector('.loading-texto');
        if (p) p.textContent = novoTexto;
      }
    };
  }

  D.ui = {
    icone: icone,
    toast: toast,
    confirmar: confirmar,
    abrirModal: abrirModal,
    mostrarCarregando: mostrarCarregando,
    baixarArquivo: baixarArquivo,
    copiarTexto: copiarTexto,
    cabecalho: cabecalho,
    badgeTipo: badgeTipo,
    vazio: vazio
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
