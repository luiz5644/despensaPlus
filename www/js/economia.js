/*
 * despensaPlus - Painel e cálculos de Economia
 * Estimativas locais de economia por sobras, por preço histórico e comparação mensal x avulsa.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./utils.js'), require('./sugestao.js'));
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.economia = factory(root.Despensa.utils, root.Despensa.sugestao);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (utils, sugestao) {
  'use strict';

  /**
   * Encontra o menor preço unitário já pago por um produto em todas as compras.
   */
  function menorPrecoHistorico(compras, chaveProduto) {
    var menor = null;
    var dataMenor = null;

    (compras || []).forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (chave === chaveProduto) {
          var preco = Number(item.valorUnitario) || 0;
          if (preco > 0 && (menor === null || preco < menor)) {
            menor = preco;
            dataMenor = compra.data;
          }
        }
      });
    });

    return {
      menorPreco: menor != null ? utils.arredondar(menor, 2) : null,
      data: dataMenor
    };
  }

  /**
   * Compara o preço médio das compras avulsas com o das compras mensais para cada produto.
   */
  function compararMensalVsAvulsa(compras) {
    var statsPorProduto = {};

    (compras || []).forEach(function (compra) {
      var tipo = compra.tipo === 'avulsa' ? 'avulsa' : 'mensal';
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (!chave) return;

        if (!statsPorProduto[chave]) {
          statsPorProduto[chave] = {
            chave: chave,
            nome: item.nome,
            mensal: { somaValor: 0, somaQtd: 0 },
            avulsa: { somaValor: 0, somaQtd: 0 }
          };
        }

        var qtd = Number(item.quantidade) || 0;
        var valorTotal = Number(item.quantidade * item.valorUnitario) || 0;

        statsPorProduto[chave][tipo].somaValor += valorTotal;
        statsPorProduto[chave][tipo].somaQtd += qtd;
      });
    });

    var comparacoes = [];
    Object.keys(statsPorProduto).forEach(function (chave) {
      var p = statsPorProduto[chave];
      if (p.mensal.somaQtd > 0 && p.avulsa.somaQtd > 0) {
        var mediaMensal = utils.arredondar(p.mensal.somaValor / p.mensal.somaQtd, 2);
        var mediaAvulsa = utils.arredondar(p.avulsa.somaValor / p.avulsa.somaQtd, 2);
        var dif = utils.arredondar(mediaAvulsa - mediaMensal, 2);
        var maisCaroNaAvulsa = dif > 0.05;

        comparacoes.push({
          chave: chave,
          nome: p.nome,
          mediaMensal: mediaMensal,
          mediaAvulsa: mediaAvulsa,
          diferenca: dif,
          percentualMaisCaro: mediaMensal > 0 ? utils.arredondar((dif / mediaMensal) * 100, 1) : 0,
          maisCaroNaAvulsa: maisCaroNaAvulsa
        });
      }
    });

    return comparacoes.sort(function (a, b) {
      return b.diferenca - a.diferenca;
    });
  }

  /**
   * Calcula o painel de economia consolidado:
   * 1. Gasto mês atual vs anterior
   * 2. Economia por sobras
   * 3. Economia por preço (menor preço histórico)
   * 4. Comparação avulsa vs mensal
   * 5. Total potencial estimado
   */
  function calcularPainelEconomia(compras, sobrasAtivas, dataReferencia) {
    var hoje = utils.dataValidaISO(dataReferencia) ? dataReferencia : utils.hojeISO();
    var mesAtual = utils.mesDeISO(hoje);
    var comparacaoMes = sugestao.compararMes(compras, mesAtual);

    // Sugestão para o próximo mês (incluindo sobras ativas)
    var resSugestao = sugestao.calcularSugestao(compras, hoje, sobrasAtivas);

    var economiaSobrasTotal = 0;
    var detalhesSobras = [];

    // Todos os itens da sugestão (inclusive os que foram para 'Já tem em casa')
    var todosItensSugestao = (resSugestao.itens || []).concat(resSugestao.jaTemEmCasa || []);

    todosItensSugestao.forEach(function (item) {
      var sobra = Number(item.sobra) || 0;
      var valorUnitario = Number(item.valorUnitario) || 0;
      if (sobra > 0 && valorUnitario > 0) {
        // Quantidade que deixou de ser sugerida limitada à quantidade que seria comprada
        var qtdDescontada = Math.min(sobra, item.quantidadeComprada != null ? item.quantidadeComprada : sobra);
        var valorEconomizado = utils.arredondar(qtdDescontada * valorUnitario, 2);
        if (valorEconomizado > 0) {
          economiaSobrasTotal += valorEconomizado;
          detalhesSobras.push({
            nome: item.nome,
            quantidadeSobrada: qtdDescontada,
            valorUnitario: valorUnitario,
            economia: valorEconomizado
          });
        }
      }
    });

    economiaSobrasTotal = utils.arredondar(economiaSobrasTotal, 2);

    // 3. Economia por preço histórico sobre as quantidades sugeridas
    var economiaPrecoTotal = 0;
    var detalhesPreco = [];

    (resSugestao.itens || []).forEach(function (item) {
      var qtdSugerida = Number(item.quantidade) || 0;
      var precoAtual = Number(item.valorUnitario) || 0;

      if (qtdSugerida > 0 && precoAtual > 0) {
        var hist = menorPrecoHistorico(compras, item.chave);
        if (hist.menorPreco !== null && hist.menorPreco < precoAtual) {
          var difUnit = utils.arredondar(precoAtual - hist.menorPreco, 2);
          var econItem = utils.arredondar(qtdSugerida * difUnit, 2);

          if (econItem > 0) {
            economiaPrecoTotal += econItem;
            detalhesPreco.push({
              nome: item.nome,
              quantidadeSugerida: qtdSugerida,
              precoAtual: precoAtual,
              menorPreco: hist.menorPreco,
              diferencaUnitaria: difUnit,
              economia: econItem
            });
          }
        }
      }
    });

    economiaPrecoTotal = utils.arredondar(economiaPrecoTotal, 2);

    // 4. Comparação avulsa vs mensal
    var avulsaVsMensal = compararMensalVsAvulsa(compras);
    var itensMaisCarosAvulsa = avulsaVsMensal.filter(function (it) {
      return it.maisCaroNaAvulsa;
    });

    // 5. Total potencial
    var totalPotencial = utils.arredondar(economiaSobrasTotal + economiaPrecoTotal, 2);
    var mesesComDados = sugestao.mesesComDados(compras);
    var temHistoricoSuficiente = mesesComDados.length >= 1 && (compras || []).length >= 2;

    return {
      mesAtual: mesAtual,
      temHistoricoSuficiente: temHistoricoSuficiente,
      comparacaoMes: comparacaoMes,
      economiaSobras: {
        total: economiaSobrasTotal,
        detalhes: detalhesSobras
      },
      economiaPreco: {
        total: economiaPrecoTotal,
        detalhes: detalhesPreco
      },
      avulsaVsMensal: {
        todos: avulsaVsMensal,
        maisCarosNaAvulsa: itensMaisCarosAvulsa
      },
      totalPotencial: totalPotencial
    };
  }

  /**
   * Abre um modal interativo com a composição detalhada da economia estimada.
   */
  function abrirModalDetalhes(ui, painel) {
    if (!painel) return;

    var html = '<div class="modal-economia">';
    html += '<p class="texto-ajuda" style="margin-top:0">Valores sempre rotulados como <strong>estimativa</strong>, calculados localmente com base no seu histórico.</p>';

    // Seção Sobras
    html += '<div class="bloco-econ">' +
      '<div class="bloco-econ__topo">' +
        '<strong>1. Economia por sobras</strong>' +
        '<span class="badge badge--mensal">' + utils.formatarMoeda(painel.economiaSobras.total) + '</span>' +
      '</div>' +
      '<p class="texto-ajuda">O que você ainda tem em casa e deixou de ser sugerido para a próxima compra:</p>';

    if (painel.economiaSobras.detalhes.length) {
      html += '<ul class="lista-detalhe-econ">';
      painel.economiaSobras.detalhes.forEach(function (d) {
        html += '<li>' +
          '<span>' + utils.escapeHtml(d.nome) + ' (' + utils.formatarQuantidade(d.quantidadeSobrada) + ' × ' +
            utils.formatarMoeda(d.valorUnitario) + ')</span>' +
          '<strong>' + utils.formatarMoeda(d.economia) + '</strong>' +
        '</li>';
      });
      html += '</ul>';
    } else {
      html += '<p class="texto-ajuda" style="font-style:italic">Nenhuma sobra ativa abatendo produtos da sugestão.</p>';
    }
    html += '</div>';

    // Seção Menor Preço
    html += '<div class="bloco-econ">' +
      '<div class="bloco-econ__topo">' +
        '<strong>2. Potencial por preço histórico</strong>' +
        '<span class="badge badge--avulsa">' + utils.formatarMoeda(painel.economiaPreco.total) + '</span>' +
      '</div>' +
      '<p class="texto-ajuda">Diferença se você pagar o menor valor já registrado em compras anteriores:</p>';

    if (painel.economiaPreco.detalhes.length) {
      html += '<ul class="lista-detalhe-econ">';
      painel.economiaPreco.detalhes.forEach(function (d) {
        html += '<li>' +
          '<div>' +
            '<strong>' + utils.escapeHtml(d.nome) + '</strong>' +
            '<small>Último: ' + utils.formatarMoeda(d.precoAtual) + ' | Menor: ' + utils.formatarMoeda(d.menorPreco) +
              ' (dif. ' + utils.formatarMoeda(d.diferencaUnitaria) + '/un.)</small>' +
          '</div>' +
          '<strong>' + utils.formatarMoeda(d.economia) + '</strong>' +
        '</li>';
      });
      html += '</ul>';
    } else {
      html += '<p class="texto-ajuda" style="font-style:italic">Os itens da sugestão já estão no menor preço histórico ou não possuem compras anteriores.</p>';
    }
    html += '</div>';

    // Seção Compras Avulsas
    if (painel.avulsaVsMensal.maisCarosNaAvulsa.length) {
      html += '<div class="bloco-econ">' +
        '<div class="bloco-econ__topo">' +
          '<strong>3. Alerta: Compras Avulsas</strong>' +
          '<span class="badge badge--alerta">Atenção</span>' +
        '</div>' +
        '<p class="texto-ajuda">Produtos que costumam sair mais caros quando comprados avulsos durante o mês:</p>' +
        '<ul class="lista-detalhe-econ">';
      painel.avulsaVsMensal.maisCarosNaAvulsa.forEach(function (a) {
        html += '<li>' +
          '<div>' +
            '<strong>' + utils.escapeHtml(a.nome) + '</strong>' +
            '<small>Mensal: ' + utils.formatarMoeda(a.mediaMensal) + ' | Avulsa: ' + utils.formatarMoeda(a.mediaAvulsa) + '</small>' +
          '</div>' +
          '<strong class="texto-perigo">+' + a.percentualMaisCaro + '%</strong>' +
        '</li>';
      });
      html += '</ul></div>';
    }

    if (!painel.temHistoricoSuficiente) {
      html += '<div class="aviso-alerta aviso-alerta--info" style="margin-top:12px">' +
        ui.icone('info') +
        '<div>' +
          '<strong>Histórico inicial</strong>' +
          '<p>Com menos de 1 mês completo de histórico, as estimativas são parciais e ficarão mais inteligentes a cada compra registrada.</p>' +
        '</div>' +
      '</div>';
    }

    html += '<div class="total-destaque-modal" style="margin-top:16px;text-align:right">' +
      '<span>Total potencial estimado: </span>' +
      '<strong style="font-size:1.3rem;color:var(--cor-primaria)">' + utils.formatarMoeda(painel.totalPotencial) + '</strong>' +
    '</div>';

    html += '</div>';

    ui.abrirModal('Painel de Economia (Estimativa)', html);
  }

  return {
    menorPrecoHistorico: menorPrecoHistorico,
    compararMensalVsAvulsa: compararMensalVsAvulsa,
    calcularPainelEconomia: calcularPainelEconomia,
    abrirModalDetalhes: abrirModalDetalhes
  };
});
