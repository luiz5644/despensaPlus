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
    var sobras = storage.listarSobras({ status: 'ativa' });
    var resultado = sugestao.calcularSugestao(compras, utils.hojeISO(), sobras);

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

    function clonar(item) {
      return Object.assign({}, item);
    }

    var originalSugeridos = resultado.itens.map(clonar);
    var originalJaTem = resultado.jaTemEmCasa.map(clonar);
    var sugeridos = originalSugeridos.map(clonar);
    var jaTem = originalJaTem.map(clonar);

    html += '<div class="cartao cartao--base">' +
      '<div class="cartao--base__icone">' + ui.icone('sugestao') + '</div>' +
      '<div class="cartao--base__texto">' +
        '<p>Baseada nas compras de</p>' +
        '<strong>' + utils.capitalizar(utils.formatarMes(resultado.referencia)) + '</strong>' +
        '<span>' + (resultado.fallback
          ? 'O mês anterior não teve compras, então usamos o mês mais recente com dados.'
          : (sobras.length
            ? 'Soma das compras do mês anterior, já descontando as sobras ativas.'
            : 'Soma das compras mensais e avulsas do mês anterior.')) + '</span>' +
      '</div>' +
    '</div>';

    html += '<a class="botao botao--secundario botao--bloco atalho-sobras" href="#/sobras">' +
      ui.icone('sobras') + ' Registrar sobras do mês' +
    '</a>';

    if (!sugeridos.length && !jaTem.length) {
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

    html += '<div class="secao secao--ja-tem" id="secao-ja-tem"' + (jaTem.length ? '' : ' hidden') + '>' +
      '<div class="secao__cabecalho">' +
        '<h2>Já tem em casa</h2>' +
        '<span class="contador" id="contador-ja-tem">' + jaTem.length + '</span>' +
      '</div>' +
      '<p class="texto-ajuda">A sobra cobre a quantidade comprada no mês passado, então estes itens não entram no total estimado. Se quiser, adicione manualmente à lista.</p>' +
      '<div id="lista-ja-tem" class="lista-ja-tem"></div>' +
    '</div>';

    html += '<div class="cartao total-estimado">' +
      '<div>' +
        '<span>Total estimado</span>' +
        '<small>Quantidade sugerida × último valor unitário</small>' +
      '</div>' +
      '<strong id="total-estimado">' + utils.formatarMoeda(0) + '</strong>' +
    '</div>';

    var painelEcon = D.economia ? D.economia.calcularPainelEconomia(compras, sobras) : null;
    if (painelEcon && painelEcon.totalPotencial > 0) {
      html += '<div class="cartao cartao--destaque card-economia-sugestao">' +
        '<div class="card-economia-sugestao__conteudo">' +
          '<span class="badge-vinculo badge-vinculo--apelido">Estimativa de Economia</span>' +
          '<p>Você pode economizar cerca de <strong>' + utils.formatarMoeda(painelEcon.totalPotencial) + '</strong> no próximo mês seguindo a lista sugerida.</p>' +
        '</div>' +
        '<button type="button" class="botao botao--secundario botao--bloco botao--mini" id="btn-ver-composicao-econ">' +
          ui.icone('economia') + ' Ver composição da economia' +
        '</button>' +
      '</div>';
    }

    html += '<div class="acoes-finais">' +
      '<button type="button" class="botao botao--primario botao--bloco botao--grande" id="btn-criar-compra">' +
        ui.icone('mais') + ' Criar compra com esta lista' +
      '</button>' +
      '<p class="texto-ajuda texto-ajuda--centro">Você poderá revisar e ajustar tudo na próxima tela.</p>' +
    '</div>';

    html += '</section>';
    el.innerHTML = html;

    var container = el.querySelector('#lista-sugestao');
    var containerJaTem = el.querySelector('#lista-ja-tem');
    var secaoJaTem = el.querySelector('#secao-ja-tem');
    var contadorJaTem = el.querySelector('#contador-ja-tem');
    var totalEl = el.querySelector('#total-estimado');

    function textoConta(item) {
      var base = 'Comprou ' + utils.formatarQuantidade(item.quantidadeComprada) +
        ' | Sobrou ' + utils.formatarQuantidade(item.sobra) +
        ' | Sugerido ' + utils.formatarQuantidade(item.quantidade);
      if (item.menorPreco != null) {
        base += ' | Menor preço ' + utils.formatarMoeda(item.menorPreco);
      }
      return base;
    }

    function atualizarTotal() {
      totalEl.textContent = utils.formatarMoeda(sugestao.totalSugestao(sugeridos));
    }

    function atualizarContadorJaTem() {
      if (contadorJaTem) contadorJaTem.textContent = jaTem.length;
      if (secaoJaTem) secaoJaTem.hidden = !jaTem.length;
    }

    function renderizarSugeridos() {
      if (!sugeridos.length) {
        container.innerHTML = '<p class="lista-vazia">Nenhum item na lista sugerida. Veja "Já tem em casa" ou use "Restaurar".</p>';
      } else {
        container.innerHTML = sugeridos.map(function (item, indice) {
          var subtotal = Number(item.quantidade) * Number(item.valorUnitario);
          var nomeSeguro = utils.escapeHtml(item.nome);
          var ultimaCompra = item.ultimaCompraData
            ? 'Última compra em ' + utils.formatarData(item.ultimaCompraData)
            : 'Sem compra anterior registrada';

          return '<div class="sugestao-linha">' +
            '<div class="sugestao-linha__topo">' +
              '<div class="sugestao-linha__nome">' +
                '<strong>' + nomeSeguro + '</strong>' +
                '<small class="sugestao-linha__conta" data-conta="' + indice + '">' +
                  textoConta(item) +
                '</small>' +
                '<small class="sugestao-linha__data">' + ultimaCompra + '</small>' +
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
      }
      atualizarTotal();
    }

    function renderizarJaTem() {
      if (!jaTem.length) {
        containerJaTem.innerHTML = '';
        atualizarContadorJaTem();
        return;
      }

      containerJaTem.innerHTML = jaTem.map(function (item, indice) {
        var nomeSeguro = utils.escapeHtml(item.nome);
        return '<div class="ja-tem-linha">' +
          '<div class="ja-tem-linha__info">' +
            '<strong>' + nomeSeguro + '</strong>' +
            '<small>' + textoConta(item) + '</small>' +
          '</div>' +
          '<button type="button" class="botao botao--secundario botao--mini" data-adicionar="' + indice + '">' +
            ui.icone('mais') + ' Adicionar' +
          '</button>' +
        '</div>';
      }).join('');

      atualizarContadorJaTem();
    }

    function renderizarTudo() {
      renderizarSugeridos();
      renderizarJaTem();
    }

    container.addEventListener('input', function (evento) {
      var input = evento.target.closest('[data-qtd]');
      if (!input) return;

      var indice = Number(input.getAttribute('data-qtd'));
      if (!sugeridos[indice]) return;

      var quantidade = utils.parseNumero(input.value);
      sugeridos[indice].quantidade = Number.isFinite(quantidade) && quantidade > 0 ? quantidade : 0;

      var subtotal = sugeridos[indice].quantidade * Number(sugeridos[indice].valorUnitario);
      var subtotalEl = container.querySelector('[data-subtotal="' + indice + '"]');
      if (subtotalEl) subtotalEl.textContent = utils.formatarMoeda(subtotal);

      var contaEl = container.querySelector('[data-conta="' + indice + '"]');
      if (contaEl) contaEl.textContent = textoConta(sugeridos[indice]);

      atualizarTotal();
    });

    container.addEventListener('focusout', function (evento) {
      var input = evento.target.closest('[data-qtd]');
      if (!input) return;
      var indice = Number(input.getAttribute('data-qtd'));
      if (!sugeridos[indice]) return;
      input.value = utils.formatarQuantidade(sugeridos[indice].quantidade);
    });

    container.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-remover]');
      if (!botao) return;

      var indice = Number(botao.getAttribute('data-remover'));
      if (!sugeridos[indice]) return;

      var item = sugeridos.splice(indice, 1)[0];
      var eraManual = Boolean(item.manual);
      if (eraManual) {
        item.quantidade = 0;
        item.manual = false;
        jaTem.push(item);
      }

      renderizarTudo();
      ui.toast(item.nome + (eraManual ? ' voltou para "Já tem em casa".' : ' removido da sugestão.'));
    });

    containerJaTem.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-adicionar]');
      if (!botao) return;

      var indice = Number(botao.getAttribute('data-adicionar'));
      if (!jaTem[indice]) return;

      var item = jaTem.splice(indice, 1)[0];
      item.quantidade = 1;
      item.manual = true;
      item.subtotal = utils.arredondar(item.valorUnitario, 2);
      sugeridos.push(item);

      renderizarTudo();
      ui.toast(item.nome + ' adicionado à lista. Ajuste a quantidade.');
    });

    el.querySelector('#btn-restaurar').addEventListener('click', function () {
      sugeridos = originalSugeridos.map(clonar);
      jaTem = originalJaTem.map(clonar);
      renderizarTudo();
      ui.toast('Lista restaurada.');
    });

    el.querySelector('#btn-criar-compra').addEventListener('click', function () {
      var selecionados = sugeridos.filter(function (item) {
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

    var btnVerComposicao = el.querySelector('#btn-ver-composicao-econ');
    if (btnVerComposicao && painelEcon && D.economia) {
      btnVerComposicao.addEventListener('click', function () {
        D.economia.abrirModalDetalhes(ui, painelEcon);
      });
    }

    renderizarTudo();
  }

  D.telas = D.telas || {};
  D.telas.sugestao = { render: render };
})(window.Despensa);
