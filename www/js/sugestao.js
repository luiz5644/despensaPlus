/*
 * despensaPlus - regras de negócio e sugestão
 * Funções puras: totais, resumo mensal, comparação e sugestão de compra.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./utils.js'));
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.sugestao = factory(root.Despensa.utils);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (utils) {
  'use strict';

  function totalItem(item) {
    var quantidade = Number(item && item.quantidade);
    var valor = Number(item && item.valorUnitario);
    if (!Number.isFinite(quantidade) || !Number.isFinite(valor)) return 0;
    return utils.arredondar(quantidade * valor, 2);
  }

  function totalCompra(compra) {
    if (!compra || !Array.isArray(compra.itens)) return 0;
    var total = compra.itens.reduce(function (soma, item) {
      return soma + totalItem(item);
    }, 0);
    return utils.arredondar(total, 2);
  }

  function comprasDoMes(compras, anoMes) {
    return (compras || []).filter(function (compra) {
      return utils.mesDeISO(compra.data) === anoMes;
    });
  }

  function resumoMes(compras, anoMes) {
    var doMes = comprasDoMes(compras, anoMes);
    var total = 0;
    var totalMensal = 0;
    var totalAvulsa = 0;
    var qtdItens = 0;

    doMes.forEach(function (compra) {
      var valor = totalCompra(compra);
      total += valor;
      if (compra.tipo === 'avulsa') {
        totalAvulsa += valor;
      } else {
        totalMensal += valor;
      }
      qtdItens += Array.isArray(compra.itens) ? compra.itens.length : 0;
    });

    return {
      mes: anoMes,
      compras: doMes,
      qtdCompras: doMes.length,
      qtdItens: qtdItens,
      total: utils.arredondar(total, 2),
      totalMensal: utils.arredondar(totalMensal, 2),
      totalAvulsa: utils.arredondar(totalAvulsa, 2)
    };
  }

  function compararMes(compras, anoMes) {
    var atual = resumoMes(compras, anoMes);
    var anterior = resumoMes(compras, utils.mesAnterior(anoMes));
    var diferenca = utils.arredondar(atual.total - anterior.total, 2);
    var percentual = anterior.total > 0
      ? utils.arredondar((diferenca / anterior.total) * 100, 1)
      : null;

    return {
      mesAtual: anoMes,
      mesAnterior: anterior.mes,
      totalAtual: atual.total,
      totalAnterior: anterior.total,
      diferenca: diferenca,
      percentual: percentual,
      temDadosAnteriores: anterior.qtdCompras > 0
    };
  }

  function mesesComDados(compras) {
    var mapa = {};
    (compras || []).forEach(function (compra) {
      if (utils.dataValidaISO(compra.data)) {
        mapa[utils.mesDeISO(compra.data)] = true;
      }
    });
    return Object.keys(mapa).sort(function (a, b) {
      return b.localeCompare(a);
    });
  }

  /**
   * Mês-base da sugestão:
   * 1) mês anterior ao mês de referência, se tiver compras;
   * 2) caso contrário, o mês mais recente que tiver dados.
   */
  function referenciaSugestao(compras, dataReferencia) {
    var data = utils.dataValidaISO(dataReferencia) ? dataReferencia : utils.hojeISO();
    var mesAnterior = utils.mesAnterior(utils.mesDeISO(data));

    if (comprasDoMes(compras, mesAnterior).length > 0) {
      return { mes: mesAnterior, baseMesAnterior: true, fallback: false };
    }

    var meses = mesesComDados(compras);
    if (meses.length > 0) {
      return { mes: meses[0], baseMesAnterior: false, fallback: true };
    }

    return { mes: null, baseMesAnterior: false, fallback: false };
  }

  /**
   * Para cada produto, soma as quantidades do mês-base (mensal + avulsas)
   * e usa o valor unitário da última compra registrada do produto.
   */
  function calcularSugestao(compras, dataReferencia) {
    var referencia = referenciaSugestao(compras, dataReferencia);
    if (!referencia.mes) {
      return {
        referencia: null,
        baseMesAnterior: false,
        fallback: false,
        itens: [],
        total: 0
      };
    }

    var doMes = comprasDoMes(compras, referencia.mes);
    var porChave = {};

    doMes.forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (!chave) return;

        if (!porChave[chave]) {
          porChave[chave] = {
            chave: chave,
            nome: item.nome,
            quantidade: 0,
            valorUnitario: 0,
            ultimaCompraData: null
          };
        }

        porChave[chave].quantidade += Number(item.quantidade) || 0;
      });
    });

    // Último preço e último nome, considerando todo o histórico.
    var emOrdem = (compras || []).slice().sort(function (a, b) {
      if (a.data !== b.data) return String(a.data).localeCompare(String(b.data));
      return String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));
    });

    emOrdem.forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (!porChave[chave]) return;
        porChave[chave].valorUnitario = Number(item.valorUnitario) || 0;
        porChave[chave].ultimaCompraData = compra.data;
        porChave[chave].nome = item.nome;
      });
    });

    var itens = Object.keys(porChave).map(function (chave) {
      var item = porChave[chave];
      return {
        chave: chave,
        nome: item.nome,
        quantidade: utils.arredondar(item.quantidade, 3),
        valorUnitario: utils.arredondar(item.valorUnitario, 2),
        ultimaCompraData: item.ultimaCompraData,
        subtotal: utils.arredondar(item.quantidade * item.valorUnitario, 2)
      };
    }).filter(function (item) {
      return item.quantidade > 0;
    }).sort(function (a, b) {
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });

    var total = itens.reduce(function (soma, item) {
      return soma + item.subtotal;
    }, 0);

    return {
      referencia: referencia.mes,
      baseMesAnterior: referencia.baseMesAnterior,
      fallback: referencia.fallback,
      itens: itens,
      total: utils.arredondar(total, 2)
    };
  }

  function totalSugestao(itens) {
    var total = (itens || []).reduce(function (soma, item) {
      var quantidade = Number(item.quantidade) || 0;
      var valor = Number(item.valorUnitario) || 0;
      return soma + quantidade * valor;
    }, 0);
    return utils.arredondar(total, 2);
  }

  return {
    totalItem: totalItem,
    totalCompra: totalCompra,
    comprasDoMes: comprasDoMes,
    resumoMes: resumoMes,
    compararMes: compararMes,
    mesesComDados: mesesComDados,
    referenciaSugestao: referenciaSugestao,
    calcularSugestao: calcularSugestao,
    totalSugestao: totalSugestao
  };
});
