/*
 * despensaPlus - tela Sugestão
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var sugestao = D.sugestao;
  var ui = D.ui;

  function render(el, ctx) {
    var compras = storage.listarCompras();
    var resultado = sugestao.calcularSugestao(compras, utils.hojeISO());

    var html = '<section class="tela tela--sugestao">';
    html += ui.cabecalho('Sugestão', 'Lista para a próxima compra');

    if (!resultado.referencia) {
      html += ui.vazio({
        icone: 'sugestao',
        titulo: 'Ainda não há sugestões',
        texto: 'Registre compras para que o despensaPlus calcule a lista do próximo mês com base no que você comprou.',
        acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Adicionar compra</a>'
      });
      html += '</section>';
      el.innerHTML = html;
      return;
    }

    var original = resultado.itens.map(function (item) {
      return Object.assign({}, item);
    });
    var itens = resultado.itens.map(function (item) {
      return Object.assign({}, item);
    });

    html += '<div class="cartao cartao--base">' +
      '<div class="cartao--base__icone">' + ui.icone('sugestao') + '</div>' +
      '<div class="cartao--base__texto">' +
        '<p>Baseada nas compras de</p>' +
        '<strong>' + utils.capitalizar(utils.formatarMes(resultado.referencia)) + '</strong>' +
        '<span>' + (resultado.fallback
          ? 'O mês anterior não teve compras, então usamos o mês mais recente com dados.'
          : 'Soma das compras mensais e avulsas do mês anterior.') + '</span>' +
      '</div>' +
    '</div>';

    if (!itens.length) {
      html += ui.vazio({
        icone: 'sugestao',
        titulo: 'Nenhum item encontrado',
        texto: 'O mês-base não possui itens válidos para sugerir.',
        acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Adicionar compra</a>'
      });
      html += '</section>';
      el.innerHTML = html;
      return;
    }

    html += '<div class="secao">' +
      '<div class="secao__cabecalho">' +
        '<h2>Lista sugerida</h2>' +
        '<button type="button" class="botao--link" id="btn-restaurar">Restaurar</button>' +
      '</div>' +
      '<p class="texto-ajuda">Ajuste as quantidades ou remova o que não precisar. O valor unitário vem da última compra de cada produto.</p>' +
      '<div id="lista-sugestao" class="lista-sugestao"></div>' +
    '</div>';

    html += '<div class="cartao total-estimado">' +
      '<div>' +
        '<span>Total estimado</span>' +
        '<small>Quantidade × último valor unitário</small>' +
      '</div>' +
      '<strong id="total-estimado">' + utils.formatarMoeda(0) + '</strong>' +
    '</div>';

    html += '<div class="acoes-finais">' +
      '<button type="button" class="botao botao--primario botao--bloco botao--grande" id="btn-criar-compra">' +
        ui.icone('mais') + ' Criar compra com esta lista' +
      '</button>' +
      '<p class="texto-ajuda texto-ajuda--centro">Você poderá revisar e ajustar tudo na próxima tela.</p>' +
    '</div>';

    html += '</section>';
    el.innerHTML = html;

    var container = el.querySelector('#lista-sugestao');
    var totalEl = el.querySelector('#total-estimado');

    function atualizarTotal() {
      totalEl.textContent = utils.formatarMoeda(sugestao.totalSugestao(itens));
    }

    function renderizarLista() {
      if (!itens.length) {
        container.innerHTML = '<p class="lista-vazia">Todos os itens foram removidos. Use "Restaurar" para voltar à lista original.</p>';
        atualizarTotal();
        return;
      }

      container.innerHTML = itens.map(function (item, indice) {
        var subtotal = Number(item.quantidade) * Number(item.valorUnitario);
        var nomeSeguro = utils.escapeHtml(item.nome);
        var ultimaCompra = item.ultimaCompraData
          ? 'Última compra em ' + utils.formatarData(item.ultimaCompraData)
          : 'Sem compra anterior registrada';

        return '<div class="sugestao-linha">' +
          '<div class="sugestao-linha__topo">' +
            '<div class="sugestao-linha__nome">' +
              '<strong>' + nomeSeguro + '</strong>' +
              '<small>' + ultimaCompra + '</small>' +
            '</div>' +
            '<button type="button" class="botao-icone botao-icone--perigo" data-remover="' + indice +
              '" aria-label="Remover ' + nomeSeguro + '">' + ui.icone('lixeira') + '</button>' +
          '</div>' +
          '<div class="sugestao-linha__campos">' +
            '<label class="campo-qtd">' +
              '<span>Quantidade</span>' +
              '<input type="text" inputmode="decimal" value="' + utils.formatarQuantidade(item.quantidade) +
                '" data-qtd="' + indice + '" aria-label="Quantidade de ' + nomeSeguro + '">' +
            '</label>' +
            '<span class="sugestao-linha__preco">' +
              utils.formatarMoeda(item.valorUnitario) + '<small>/un.</small>' +
            '</span>' +
            '<strong class="sugestao-linha__subtotal" data-subtotal="' + indice + '">' +
              utils.formatarMoeda(subtotal) +
            '</strong>' +
          '</div>' +
        '</div>';
      }).join('');

      atualizarTotal();
    }

    container.addEventListener('input', function (evento) {
      var input = evento.target.closest('[data-qtd]');
      if (!input) return;

      var indice = Number(input.getAttribute('data-qtd'));
      if (!itens[indice]) return;

      var quantidade = utils.parseNumero(input.value);
      itens[indice].quantidade = Number.isFinite(quantidade) && quantidade > 0 ? quantidade : 0;

      var subtotal = itens[indice].quantidade * Number(itens[indice].valorUnitario);
      var subtotalEl = container.querySelector('[data-subtotal="' + indice + '"]');
      if (subtotalEl) subtotalEl.textContent = utils.formatarMoeda(subtotal);
      atualizarTotal();
    });

    container.addEventListener('focusout', function (evento) {
      var input = evento.target.closest('[data-qtd]');
      if (!input) return;
      var indice = Number(input.getAttribute('data-qtd'));
      if (!itens[indice]) return;
      input.value = utils.formatarQuantidade(itens[indice].quantidade);
    });

    container.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-remover]');
      if (!botao) return;
      var indice = Number(botao.getAttribute('data-remover'));
      if (!itens[indice]) return;
      var nome = itens[indice].nome;
      itens.splice(indice, 1);
      renderizarLista();
      ui.toast(nome + ' removido da sugestão.');
    });

    el.querySelector('#btn-restaurar').addEventListener('click', function () {
      itens = original.map(function (item) {
        return Object.assign({}, item);
      });
      renderizarLista();
      ui.toast('Lista restaurada.');
    });

    el.querySelector('#btn-criar-compra').addEventListener('click', function () {
      var selecionados = itens.filter(function (item) {
        return Number(item.quantidade) > 0;
      }).map(function (item) {
        return {
          produtoId: item.produtoId || null,
          nome: item.nome,
          quantidade: Number(item.quantidade),
          valorUnitario: Number(item.valorUnitario)
        };
      });

      if (!selecionados.length) {
        ui.toast('Mantenha pelo menos um item com quantidade maior que zero.', 'erro');
        return;
      }

      D.prefillCompra = {
        tipo: 'mensal',
        data: utils.hojeISO(),
        itens: selecionados
      };
      ctx.navegar('#/compra/nova');
    });

    renderizarLista();
  }

  D.telas = D.telas || {};
  D.telas.sugestao = { render: render };
})(window.Despensa);
