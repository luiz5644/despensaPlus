/*
 * despensaPlus - tela Início
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var sugestao = D.sugestao;
  var ui = D.ui;

  function render(el, ctx) {
    var compras = storage.listarCompras();
    var mes = utils.mesAtual();
    var resumo = sugestao.resumoMes(compras, mes);
    var recentes = compras.slice(0, 5);
    var sobrasAtivas = storage.listarSobras({ status: 'ativa' });

    var html = '<section class="tela tela--inicio">';

    html += '<header class="topo">' +
      '<div class="topo__marca">' +
        '<img src="img/icon-64.png" alt="" class="topo__logo" width="44" height="44">' +
        '<div class="topo__texto">' +
          '<p class="topo__ola">despensaPlus</p>' +
          '<h1 class="topo__titulo">' + utils.capitalizar(utils.formatarMes(mes)) + '</h1>' +
        '</div>' +
      '</div>' +
      '<a class="botao-icone" href="#/config" aria-label="Configurações">' + ui.icone('config') + '</a>' +
    '</header>';

    html += '<div class="cartao cartao--destaque">' +
      '<p class="destaque__rotulo">Gasto no mês</p>' +
      '<p class="destaque__valor">' + utils.formatarMoeda(resumo.total) + '</p>' +
      '<div class="destaque__stats">' +
        '<div class="destaque__stat">' +
          '<span>Itens</span>' +
          '<strong>' + resumo.qtdItens + '</strong>' +
        '</div>' +
        '<div class="destaque__stat">' +
          '<span>Mensal</span>' +
          '<strong>' + utils.formatarMoeda(resumo.totalMensal) + '</strong>' +
        '</div>' +
        '<div class="destaque__stat">' +
          '<span>Avulsa</span>' +
          '<strong>' + utils.formatarMoeda(resumo.totalAvulsa) + '</strong>' +
        '</div>' +
      '</div>' +
    '</div>';

    html += '<a class="botao botao--primario botao--grande botao--bloco" href="#/compra/nova">' +
      ui.icone('mais') + ' Adicionar compra' +
    '</a>';

    var quantidadeSobras = sobrasAtivas.length;
    html += '<a class="sobras-resumo" href="#/sobras">' +
      '<span class="sobras-resumo__icone">' + ui.icone('sobras') + '</span>' +
      '<span class="sobras-resumo__texto">' +
        '<strong>' + (quantidadeSobras
          ? quantidadeSobras + ' ' + utils.plural(quantidadeSobras, 'produto sobrando', 'produtos sobrando') + ' em casa'
          : 'Nenhum produto sobrando em casa') + '</strong>' +
        '<small>' + (quantidadeSobras ? 'Ver e editar sobras' : 'Registrar sobras do mês') + '</small>' +
      '</span>' +
      '<span class="sobras-resumo__seta">' + ui.icone('seta') + '</span>' +
    '</a>';

    var painelEcon = D.economia ? D.economia.calcularPainelEconomia(compras, sobrasAtivas) : null;
    if (painelEcon) {
      var compMes = painelEcon.comparacaoMes;
      var textoComp = compMes.temDadosAnteriores
        ? (compMes.diferenca > 0
            ? '+' + utils.formatarMoeda(compMes.diferenca) + ' (' + compMes.percentual + '%) vs mês anterior'
            : utils.formatarMoeda(Math.abs(compMes.diferenca)) + ' a menos vs mês anterior')
        : 'Sem compras no mês anterior';

      html += '<div class="card-economia" id="card-economia-inicio" role="button" tabindex="0" aria-label="Abrir detalhes do painel de economia">' +
        '<div class="card-economia__topo">' +
          '<div class="card-economia__icone">' + ui.icone('economia') + '</div>' +
          '<div class="card-economia__titulos">' +
            '<span class="card-economia__tag">Painel de Economia · Estimativa</span>' +
            '<strong>Você pode economizar cerca de ' + utils.formatarMoeda(painelEcon.totalPotencial) + '</strong>' +
          '</div>' +
        '</div>' +
        '<div class="card-economia__rodape">' +
          '<span>' + textoComp + '</span>' +
          '<span class="card-economia__link">Ver composição ' + ui.icone('seta') + '</span>' +
        '</div>' +
      '</div>';
    }

    html += '<div class="secao">' +
      '<div class="secao__cabecalho">' +
        '<h2>Últimas compras</h2>' +
        (compras.length ? '<a class="link" href="#/historico">Ver histórico</a>' : '') +
      '</div>';

    if (!recentes.length) {
      html += ui.vazio({
        icone: 'sacola',
        titulo: 'Sua despensa começa aqui',
        texto: 'Registre a primeira compra para acompanhar os gastos e receber sugestões para o próximo mês.',
        acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Registrar primeira compra</a>'
      });
    } else {
      html += '<div class="lista-compras">';
      recentes.forEach(function (compra) {
        html += cartaoCompra(compra);
      });
      html += '</div>';
    }

    html += '</div>';
    html += '</section>';

    el.innerHTML = html;

    var cardEcon = el.querySelector('#card-economia-inicio');
    if (cardEcon && painelEcon && D.economia) {
      cardEcon.addEventListener('click', function () {
        D.economia.abrirModalDetalhes(ui, painelEcon);
      });
      cardEcon.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          D.economia.abrirModalDetalhes(ui, painelEcon);
        }
      });
    }
  }

  function cartaoCompra(compra) {
    var total = sugestao.totalCompra(compra);
    var quantidade = compra.itens.length;

    return '<a class="compra-linha" href="#/compra/' + encodeURIComponent(compra.id) + '">' +
      '<span class="compra-linha__icone">' + ui.icone('sacola') + '</span>' +
      '<span class="compra-linha__info">' +
        '<span class="compra-linha__titulo">' + ui.badgeTipo(compra.tipo) + '</span>' +
        '<span class="compra-linha__meta">' +
          utils.formatarData(compra.data) + ' · ' + quantidade + ' ' + utils.plural(quantidade, 'item', 'itens') +
        '</span>' +
      '</span>' +
      '<span class="compra-linha__valor">' + utils.formatarMoeda(total) + '</span>' +
      '<span class="compra-linha__seta">' + ui.icone('seta') + '</span>' +
    '</a>';
  }

  D.telas = D.telas || {};
  D.telas.inicio = { render: render };
})(window.Despensa);
