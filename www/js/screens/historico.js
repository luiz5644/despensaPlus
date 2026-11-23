/*
 * despensaPlus - telas Histórico e detalhe do mês
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var sugestao = D.sugestao;
  var ui = D.ui;

  function render(el) {
    var compras = storage.listarCompras();
    var sobras = storage.listarSobras({ status: 'arquivada' });
    var meses = sugestao.mesesComDados(compras, sobras);

    var html = '<section class="tela tela--historico">';
    html += ui.cabecalho('Histórico', 'Seus gastos mês a mês');

    if (!meses.length) {
      html += ui.vazio({
        icone: 'calendario',
        titulo: 'Nenhum mês registrado',
        texto: 'Quando você registrar compras, os meses aparecerão aqui com os totais e a comparação.',
        acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Adicionar compra</a>'
      });
    } else {
      html += '<p class="texto-ajuda">Toque em um mês para ver as compras, os itens e os totais.</p>';
      html += '<div class="lista-meses">';

      meses.forEach(function (anoMes) {
        var resumo = sugestao.resumoMes(compras, anoMes);
        var comparacao = sugestao.compararMes(compras, anoMes);
        html += cartaoMes(anoMes, resumo, comparacao, sugestao.sobrasDoMes(sobras, anoMes).length);
      });

      html += '</div>';
    }

    html += '</section>';
    el.innerHTML = html;
  }

  function cartaoMes(anoMes, resumo, comparacao, sobrasArquivadas) {
    var percentualMensal = resumo.total > 0
      ? Math.round((resumo.totalMensal / resumo.total) * 100)
      : 0;
    var quantidadeSobras = Number(sobrasArquivadas) || 0;

    var html = '<a class="mes-card" href="#/historico/' + anoMes + '">' +
      '<div class="mes-card__topo">' +
        '<div class="mes-card__titulo">' +
          '<h2>' + utils.capitalizar(utils.formatarMes(anoMes)) + '</h2>' +
          '<p>' + resumo.qtdCompras + ' ' + utils.plural(resumo.qtdCompras, 'compra', 'compras') +
            ' · ' + resumo.qtdItens + ' ' + utils.plural(resumo.qtdItens, 'item', 'itens') +
            (quantidadeSobras
              ? ' · ' + quantidadeSobras + ' ' + utils.plural(quantidadeSobras, 'sobra', 'sobras')
              : '') + '</p>' +
        '</div>' +
        '<strong class="mes-card__valor">' + utils.formatarMoeda(resumo.total) + '</strong>' +
      '</div>';

    if (resumo.total > 0) {
      html += '<div class="barra-dupla" aria-hidden="true">' +
        '<span class="barra-dupla__mensal" style="width:' + percentualMensal + '%"></span>' +
        '<span class="barra-dupla__avulsa" style="width:' + (100 - percentualMensal) + '%"></span>' +
      '</div>';
    }

    html += '<div class="mes-card__legendas">' +
      '<span><i class="ponto ponto--mensal"></i>Mensal ' + utils.formatarMoeda(resumo.totalMensal) + '</span>' +
      '<span><i class="ponto ponto--avulsa"></i>Avulsa ' + utils.formatarMoeda(resumo.totalAvulsa) + '</span>' +
    '</div>';

    html += chipComparacao(comparacao);
    html += '</a>';

    return html;
  }

  function chipComparacao(comparacao) {
    if (!comparacao.temDadosAnteriores) {
      return '<span class="chip chip--neutro">' + ui.icone('info') + ' Sem base no mês anterior</span>';
    }

    if (Math.abs(comparacao.diferenca) < 0.005) {
      return '<span class="chip chip--neutro">' + ui.icone('check') +
        ' Mesmo valor de ' + utils.nomeDoMes(comparacao.mesAnterior) + '</span>';
    }

    var gastouMais = comparacao.diferenca > 0;
    return '<span class="chip ' + (gastouMais ? 'chip--alta' : 'chip--baixa') + '">' +
      ui.icone(gastouMais ? 'subir' : 'baixar') +
      utils.formatarMoeda(Math.abs(comparacao.diferenca)) +
      (gastouMais ? ' a mais' : ' a menos') +
    '</span>';
  }

  function renderMes(el, ctx) {
    var anoMes = ctx.params[0] || '';
    var compras = storage.listarCompras();
    var sobras = storage.listarSobras({ status: 'arquivada' });
    var valido = /^\d{4}-\d{2}$/.test(anoMes);
    var resumo = valido ? sugestao.resumoMes(compras, anoMes) : null;
    var sobrasMes = valido ? sugestao.sobrasDoMes(sobras, anoMes) : [];

    var html = '<section class="tela tela--mes">';
    html += ui.cabecalho(
      valido ? utils.capitalizar(utils.formatarMes(anoMes)) : 'Mês inválido',
      'Histórico',
      '#/historico'
    );

    if (!valido || !resumo || (!resumo.qtdCompras && !sobrasMes.length)) {
      html += ui.vazio({
        icone: 'calendario',
        titulo: 'Nenhuma compra neste mês',
        texto: 'Escolha outro mês no histórico ou registre uma nova compra.',
        acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Adicionar compra</a>'
      });
      html += '</section>';
      el.innerHTML = html;
      return;
    }

    if (resumo.qtdCompras) {
      var comparacao = sugestao.compararMes(compras, anoMes);

      html += '<div class="cartao resumo-mes">' +
        '<p class="resumo-mes__rotulo">Total gasto no mês</p>' +
        '<p class="resumo-mes__valor">' + utils.formatarMoeda(resumo.total) + '</p>' +
        '<div class="resumo-mes__grid">' +
          '<div class="resumo-mes__item">' +
            '<span>Mensal</span>' +
            '<strong>' + utils.formatarMoeda(resumo.totalMensal) + '</strong>' +
          '</div>' +
          '<div class="resumo-mes__item">' +
            '<span>Avulsa</span>' +
            '<strong>' + utils.formatarMoeda(resumo.totalAvulsa) + '</strong>' +
          '</div>' +
          '<div class="resumo-mes__item">' +
            '<span>Itens</span>' +
            '<strong>' + resumo.qtdItens + '</strong>' +
          '</div>' +
        '</div>' +
      '</div>';

      html += bannerComparacao(comparacao);

      var mensais = resumo.compras.filter(function (compra) {
        return compra.tipo !== 'avulsa';
      });
      var avulsas = resumo.compras.filter(function (compra) {
        return compra.tipo === 'avulsa';
      });

      html += '<div class="secao">' +
        '<div class="secao__cabecalho">' +
          '<h2>Compras mensais</h2>' +
          '<span class="contador">' + mensais.length + '</span>' +
        '</div>';
      if (mensais.length) {
        mensais.forEach(function (compra) {
          html += cartaoCompraDetalhado(compra);
        });
      } else {
        html += '<p class="texto-ajuda">Nenhuma compra mensal neste mês.</p>';
      }
      html += '</div>';

      html += '<div class="secao">' +
        '<div class="secao__cabecalho">' +
          '<h2>Compras avulsas</h2>' +
          '<span class="contador">' + avulsas.length + '</span>' +
        '</div>';
      if (avulsas.length) {
        avulsas.forEach(function (compra) {
          html += cartaoCompraDetalhado(compra);
        });
      } else {
        html += '<p class="texto-ajuda">Nenhuma compra avulsa neste mês.</p>';
      }
      html += '</div>';
    } else {
      html += '<div class="cartao cartao--info">' +
        '<p class="texto-ajuda">Nenhuma compra registrada neste mês. As sobras abaixo foram arquivadas no ciclo da compra mensal.</p>' +
      '</div>';
    }

    if (sobrasMes.length) {
      html += '<div class="secao">' +
        '<div class="secao__cabecalho">' +
          '<h2>Sobras daquele mês</h2>' +
          '<span class="contador">' + sobrasMes.length + '</span>' +
        '</div>' +
        '<p class="texto-ajuda">Quantidades que sobraram em casa e foram arquivadas quando a compra mensal foi registrada.</p>' +
        '<div class="lista-sobras-arquivadas">' +
          sobrasMes.map(function (sobra) {
            return '<div class="sobra-arquivada-linha">' +
              '<div class="sobra-arquivada-linha__info">' +
                '<strong>' + utils.escapeHtml(sobra.nome) + '</strong>' +
                '<small>Registrada em ' + utils.formatarData(sobra.data) + '</small>' +
              '</div>' +
              '<strong class="sobra-arquivada-linha__qtd">' +
                utils.formatarQuantidade(sobra.quantidade) +
              '</strong>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</div>';
    }

    html += '</section>';
    el.innerHTML = html;
  }

  function bannerComparacao(comparacao) {
    if (!comparacao.temDadosAnteriores) {
      return '<div class="comparacao comparacao--neutra">' +
        ui.icone('info') +
        '<p>Não há compras em <strong>' + utils.formatarMes(comparacao.mesAnterior) +
        '</strong> para comparar.</p>' +
      '</div>';
    }

    if (Math.abs(comparacao.diferenca) < 0.005) {
      return '<div class="comparacao comparacao--neutra">' +
        ui.icone('check') +
        '<p>Você gastou o <strong>mesmo valor</strong> de ' +
        utils.formatarMes(comparacao.mesAnterior) + '.</p>' +
      '</div>';
    }

    var gastouMais = comparacao.diferenca > 0;
    var percentual = comparacao.percentual != null
      ? ' <span class="comparacao__pct">(' + utils.formatarQuantidade(Math.abs(comparacao.percentual)) + '%)</span>'
      : '';

    return '<div class="comparacao ' + (gastouMais ? 'comparacao--alta' : 'comparacao--baixa') + '">' +
      ui.icone(gastouMais ? 'subir' : 'baixar') +
      '<p>Você gastou <strong>' + utils.formatarMoeda(Math.abs(comparacao.diferenca)) +
      (gastouMais ? ' a mais' : ' a menos') + '</strong> que em ' +
      utils.formatarMes(comparacao.mesAnterior) + '.' + percentual + '</p>' +
    '</div>';
  }

  function cartaoCompraDetalhado(compra) {
    var total = sugestao.totalCompra(compra);
    var itens = compra.itens.map(function (item) {
      return '<li class="item-detalhe">' +
        '<span class="item-detalhe__nome">' + utils.escapeHtml(item.nome) + '</span>' +
        '<span class="item-detalhe__calc">' +
          utils.formatarQuantidade(item.quantidade) + ' × ' + utils.formatarMoeda(item.valorUnitario) +
        '</span>' +
        '<strong class="item-detalhe__total">' + utils.formatarMoeda(sugestao.totalItem(item)) + '</strong>' +
      '</li>';
    }).join('');

    return '<article class="compra-card">' +
      '<div class="compra-card__topo">' +
        '<div class="compra-card__meta">' +
          ui.badgeTipo(compra.tipo) +
          '<span>' + utils.formatarData(compra.data) + '</span>' +
        '</div>' +
        '<div class="compra-card__acoes">' +
          '<strong>' + utils.formatarMoeda(total) + '</strong>' +
          '<a class="botao-icone" href="#/compra/' + encodeURIComponent(compra.id) +
            '" aria-label="Editar compra de ' + utils.formatarData(compra.data) + '">' +
            ui.icone('editar') +
          '</a>' +
        '</div>' +
      '</div>' +
      '<ul class="itens-detalhe">' + itens + '</ul>' +
    '</article>';
  }

  D.telas = D.telas || {};
  D.telas.historico = { render: render };
  D.telas.mes = { render: renderMes };
})(window.Despensa);
