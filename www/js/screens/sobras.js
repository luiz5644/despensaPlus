/*
 * despensaPlus - tela Sobras do mês
 * Registra o que sobrou em casa para descontar da próxima sugestão.
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var ui = D.ui;

  function render(el, ctx) {
    var ativas = storage.listarSobras({ status: 'ativa' });
    var arquivadas = storage.listarSobras({ status: 'arquivada' });

    var html = '<section class="tela tela--sobras">';
    html += ui.cabecalho('Sobras', 'O que sobrou em casa', '#/inicio');

    html += '<div class="cartao cartao--info">' +
      '<div class="info-linha">' +
        '<span>Produtos sobrando</span>' +
        '<strong>' + ativas.length + '</strong>' +
      '</div>' +
      '<p class="texto-ajuda">Registre o que ainda tem na despensa. A próxima sugestão ' +
        'desconta essas quantidades do que foi comprado no mês anterior.</p>' +
    '</div>';

    html += '<div class="cartao cartao--form-sobra">' +
      '<h2 class="cartao__titulo">Registrar sobra</h2>' +
      '<form id="form-sobra" novalidate>' +
        '<div class="campo">' +
          '<label for="sobra-produto">Produto</label>' +
          '<div class="campo__autocomplete">' +
            '<input id="sobra-produto" type="text" autocomplete="off" autocapitalize="sentences" ' +
              'placeholder="Ex.: Arroz" enterkeyhint="next">' +
            '<div class="autocomplete" id="autocomplete-sobras" hidden></div>' +
          '</div>' +
          '<span class="campo__ajuda" id="ajuda-sobra"></span>' +
          '<span class="campo__aviso" id="aviso-duplicada" hidden></span>' +
        '</div>' +
        '<div class="campo">' +
          '<label for="sobra-quantidade">Quantidade que sobrou</label>' +
          '<input id="sobra-quantidade" type="text" inputmode="decimal" ' +
            'placeholder="Ex.: 3 ou 1,5" enterkeyhint="done">' +
          '<span class="campo__ajuda">Aceita decimais. Não é necessário informar preço.</span>' +
        '</div>' +
        '<button type="submit" class="botao botao--primario botao--bloco" id="btn-salvar-sobra">' +
          ui.icone('mais') + ' Registrar sobra' +
        '</button>' +
      '</form>' +
    '</div>';

    html += '<div class="secao">' +
      '<div class="secao__cabecalho">' +
        '<h2>Sobras ativas</h2>' +
        '<span class="contador" id="contador-sobras">' + ativas.length + '</span>' +
      '</div>' +
      '<p class="texto-ajuda">Estas quantidades serão descontadas da próxima sugestão. ' +
        'Você pode editar ou excluir enquanto estiverem ativas.</p>' +
      '<div id="lista-sobras-ativas" class="lista-sobras-ativas"></div>' +
    '</div>';

    if (arquivadas.length) {
      html += '<div class="secao">' +
        '<div class="secao__cabecalho">' +
          '<h2>Sobras arquivadas</h2>' +
          '<span class="contador">' + arquivadas.length + '</span>' +
        '</div>' +
        '<p class="texto-ajuda">Sobras encerradas quando uma nova compra mensal foi registrada.</p>' +
        '<div class="lista-sobras-arquivadas">' +
          agruparPorMes(arquivadas).map(function (grupo) {
            return '<div class="sobra-mes">' +
              '<h3>' + utils.capitalizar(utils.formatarMes(grupo.mes)) + '</h3>' +
              '<ul>' + grupo.sobras.map(function (sobra) {
                return '<li class="sobra-arquivada">' +
                  '<span>' + utils.escapeHtml(sobra.nome) + '</span>' +
                  '<strong>' + utils.formatarQuantidade(sobra.quantidade) + '</strong>' +
                '</li>';
              }).join('') + '</ul>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
    }

    html += '</section>';
    el.innerHTML = html;

    configurar(el);
  }

  function agruparPorMes(sobras) {
    var grupos = {};
    sobras.forEach(function (sobra) {
      var mes = sobra.mesReferencia || utils.mesDeISO(sobra.data);
      grupos[mes] = grupos[mes] || [];
      grupos[mes].push(sobra);
    });

    return Object.keys(grupos).sort(function (a, b) {
      return b.localeCompare(a);
    }).map(function (mes) {
      return { mes: mes, sobras: grupos[mes] };
    });
  }

  function configurar(el) {
    var form = el.querySelector('#form-sobra');
    var nomeInput = el.querySelector('#sobra-produto');
    var qtdInput = el.querySelector('#sobra-quantidade');
    var autocomplete = el.querySelector('#autocomplete-sobras');
    var ajuda = el.querySelector('#ajuda-sobra');
    var avisoDuplicada = el.querySelector('#aviso-duplicada');
    var lista = el.querySelector('#lista-sobras-ativas');
    var contador = el.querySelector('#contador-sobras');
    var editandoId = null;

    function produtos() {
      return storage.listarProdutos();
    }

    function sobraAtivaDoTexto(texto) {
      var chave = utils.normalizar(texto);
      if (!chave) return null;
      return storage.listarSobras({ status: 'ativa' }).filter(function (sobra) {
        return sobra.chave === chave;
      })[0] || null;
    }

    function atualizarAjuda() {
      var texto = nomeInput.value.trim();
      if (!texto) {
        ajuda.textContent = '';
        avisoDuplicada.hidden = true;
        avisoDuplicada.textContent = '';
        return;
      }

      var existente = produtos().filter(function (produto) {
        return produto.chave === utils.normalizar(texto);
      })[0];

      ajuda.textContent = existente
        ? 'Produto já cadastrado como "' + existente.nome + '".'
        : 'Produto novo — será cadastrado ao registrar a sobra.';

      var sobra = sobraAtivaDoTexto(texto);
      var quantidade = utils.parseNumero(qtdInput.value);
      if (sobra) {
        var total = sobra.quantidade +
          (Number.isFinite(quantidade) && quantidade > 0 ? quantidade : 0);
        avisoDuplicada.hidden = false;
        avisoDuplicada.textContent = 'Você já tem ' +
          utils.formatarQuantidade(sobra.quantidade) + ' de ' + sobra.nome +
          ' em casa. A nova quantidade será somada' +
          (total > sobra.quantidade
            ? ' (total: ' + utils.formatarQuantidade(total) + ').'
            : '.');
      } else {
        avisoDuplicada.hidden = true;
        avisoDuplicada.textContent = '';
      }
    }

    function mostrarSugestoes() {
      var termo = utils.normalizar(nomeInput.value);
      var encontrados = produtos().filter(function (produto) {
        return !termo || produto.chave.indexOf(termo) >= 0;
      }).sort(function (a, b) {
        var aInicio = termo && a.chave.indexOf(termo) === 0 ? 0 : 1;
        var bInicio = termo && b.chave.indexOf(termo) === 0 ? 0 : 1;
        if (aInicio !== bInicio) return aInicio - bInicio;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      }).slice(0, 6);

      if (!encontrados.length) {
        autocomplete.hidden = true;
        autocomplete.innerHTML = '';
        return;
      }

      autocomplete.innerHTML = encontrados.map(function (produto) {
        return '<button type="button" data-produto-id="' + utils.escapeHtml(produto.id) + '">' +
          utils.escapeHtml(produto.nome) +
        '</button>';
      }).join('');
      autocomplete.hidden = false;

      if (D.tecladoApp) {
        D.tecladoApp.garantirVisivel(autocomplete);
      }
    }

    function esconderSugestoes() {
      autocomplete.hidden = true;
    }

    function renderizarLista() {
      var ativas = storage.listarSobras({ status: 'ativa' });
      contador.textContent = ativas.length;

      if (!ativas.length) {
        lista.innerHTML = '<p class="lista-vazia">Nenhuma sobra ativa. ' +
          'Registre acima o que ainda tem em casa.</p>';
        return;
      }

      lista.innerHTML = ativas.map(function (sobra) {
        var nomeSeguro = utils.escapeHtml(sobra.nome);
        var editando = sobra.id === editandoId;

        return '<div class="sobra-linha' + (editando ? ' sobra-linha--editando' : '') + '">' +
          '<div class="sobra-linha__info">' +
            '<strong>' + nomeSeguro + '</strong>' +
            '<small>' + utils.formatarQuantidade(sobra.quantidade) + ' · registrada em ' +
              utils.formatarData(sobra.data) + '</small>' +
          '</div>' +
          (editando
            ? '<div class="sobra-linha__edicao">' +
                '<input type="text" inputmode="decimal" value="' +
                  utils.formatarQuantidade(sobra.quantidade) + '" data-qtd-edicao="' +
                  utils.escapeHtml(sobra.id) + '" aria-label="Nova quantidade de ' + nomeSeguro + '">' +
                '<button type="button" class="botao-icone" data-salvar="' + utils.escapeHtml(sobra.id) +
                  '" aria-label="Salvar ' + nomeSeguro + '">' + ui.icone('check') + '</button>' +
                '<button type="button" class="botao-icone" data-cancelar="' + utils.escapeHtml(sobra.id) +
                  '" aria-label="Cancelar edição de ' + nomeSeguro + '">' + ui.icone('fechar') + '</button>' +
              '</div>'
            : '<div class="sobra-linha__acoes">' +
                '<button type="button" class="botao-icone" data-editar="' + utils.escapeHtml(sobra.id) +
                  '" aria-label="Editar ' + nomeSeguro + '">' + ui.icone('editar') + '</button>' +
                '<button type="button" class="botao-icone botao-icone--perigo" data-excluir="' +
                  utils.escapeHtml(sobra.id) + '" aria-label="Excluir ' + nomeSeguro + '">' +
                  ui.icone('lixeira') + '</button>' +
              '</div>') +
        '</div>';
      }).join('');

      var inputEdicao = lista.querySelector('[data-qtd-edicao]');
      if (inputEdicao) {
        inputEdicao.focus();
        inputEdicao.select();
      }
    }

    nomeInput.addEventListener('input', function () {
      atualizarAjuda();
      mostrarSugestoes();
    });

    nomeInput.addEventListener('focus', mostrarSugestoes);

    qtdInput.addEventListener('input', atualizarAjuda);

    autocomplete.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-produto-id]');
      if (!botao) return;

      var produto = produtos().filter(function (registro) {
        return registro.id === botao.getAttribute('data-produto-id');
      })[0];

      if (produto) {
        nomeInput.value = produto.nome;
        atualizarAjuda();
        qtdInput.focus();
      }
      esconderSugestoes();
    });

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();

      var nome = nomeInput.value.trim();
      if (!nome) {
        ui.toast('Informe o nome do produto.', 'erro');
        nomeInput.focus();
        return;
      }

      var quantidade = utils.parseNumero(qtdInput.value);
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        ui.toast('Informe uma quantidade maior que zero.', 'erro');
        qtdInput.focus();
        return;
      }

      try {
        var resultado = storage.registrarSobra({
          nome: nome,
          quantidade: quantidade,
          data: utils.hojeISO()
        });

        if (resultado.somou) {
          ui.toast('Sobra somada: ' + resultado.sobra.nome + ' agora tem ' +
            utils.formatarQuantidade(resultado.sobra.quantidade) + '.');
        } else {
          ui.toast('Sobra registrada: ' + resultado.sobra.nome + ' (' +
            utils.formatarQuantidade(resultado.sobra.quantidade) + ').');
        }

        nomeInput.value = '';
        qtdInput.value = '';
        ajuda.textContent = '';
        avisoDuplicada.hidden = true;
        avisoDuplicada.textContent = '';
        esconderSugestoes();
        renderizarLista();
        nomeInput.focus();
      } catch (erro) {
        ui.toast(erro.message || 'Não foi possível registrar a sobra.', 'erro');
      }
    });

    lista.addEventListener('click', function (evento) {
      var editar = evento.target.closest('[data-editar]');
      if (editar) {
        editandoId = editar.getAttribute('data-editar');
        renderizarLista();
        return;
      }

      var cancelar = evento.target.closest('[data-cancelar]');
      if (cancelar) {
        editandoId = null;
        renderizarLista();
        return;
      }

      var salvar = evento.target.closest('[data-salvar]');
      if (salvar) {
        salvarQuantidade(salvar.getAttribute('data-salvar'));
        return;
      }

      var excluir = evento.target.closest('[data-excluir]');
      if (excluir) {
        excluirSobra(excluir.getAttribute('data-excluir'));
      }
    });

    lista.addEventListener('keydown', function (evento) {
      if (evento.key !== 'Enter') return;
      var input = evento.target.closest('[data-qtd-edicao]');
      if (!input) return;
      evento.preventDefault();
      salvarQuantidade(input.getAttribute('data-qtd-edicao'));
    });

    function salvarQuantidade(id) {
      var input = lista.querySelector('[data-qtd-edicao="' + id + '"]');
      if (!input) return;

      var quantidade = utils.parseNumero(input.value);
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        ui.toast('Informe uma quantidade maior que zero.', 'erro');
        input.focus();
        return;
      }

      try {
        var sobra = storage.atualizarSobra(id, quantidade);
        editandoId = null;
        ui.toast('Sobra de ' + sobra.nome + ' atualizada para ' +
          utils.formatarQuantidade(sobra.quantidade) + '.');
        renderizarLista();
      } catch (erro) {
        ui.toast(erro.message || 'Não foi possível atualizar a sobra.', 'erro');
      }
    }

    async function excluirSobra(id) {
      var sobra = storage.obterSobra(id);
      if (!sobra) return;

      var confirmou = await ui.confirmar({
        titulo: 'Excluir sobra?',
        mensagem: 'A sobra de ' + utils.formatarQuantidade(sobra.quantidade) + ' de ' +
          sobra.nome + ' será removida e deixará de descontar da sugestão.',
        textoConfirmar: 'Excluir',
        perigoso: true
      });
      if (!confirmou) return;

      try {
        storage.excluirSobra(id);
        editandoId = null;
        ui.toast('Sobra de ' + sobra.nome + ' excluída.');
        renderizarLista();
      } catch (erro) {
        ui.toast(erro.message || 'Não foi possível excluir a sobra.', 'erro');
      }
    }

    renderizarLista();
  }

  D.telas = D.telas || {};
  D.telas.sobras = { render: render };
})(window.Despensa);
