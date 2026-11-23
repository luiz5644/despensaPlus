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

  function mesesComDados(compras, sobras) {
    var mapa = {};
    (compras || []).forEach(function (compra) {
      if (utils.dataValidaISO(compra.data)) {
        mapa[utils.mesDeISO(compra.data)] = true;
      }
    });
    (sobras || []).forEach(function (sobra) {
      if (sobra && sobra.status === 'arquivada' &&
          /^\d{4}-\d{2}$/.test(String(sobra.mesReferencia || ''))) {
        mapa[sobra.mesReferencia] = true;
      }
    });
    return Object.keys(mapa).sort(function (a, b) {
      return b.localeCompare(a);
    });
  }

  function sobrasDoMes(sobras, anoMes) {
    return (sobras || []).filter(function (sobra) {
      return sobra && sobra.status === 'arquivada' && sobra.mesReferencia === anoMes;
    });
  }

  /**
   * Soma as sobras ativas por produto (chave normalizada).
   * Retorna um mapa chave -> quantidade.
   */
  function sobrasAtivasPorChave(sobras) {
    var mapa = {};
    (sobras || []).forEach(function (sobra) {
      if (!sobra || sobra.status !== 'ativa') return;
      var chave = sobra.chave || utils.normalizar(sobra.nome);
      if (!chave) return;
      var quantidade = Number(sobra.quantidade) || 0;
      if (quantidade <= 0) return;
      mapa[chave] = (mapa[chave] || 0) + quantidade;
    });
    return mapa;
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
   * Para cada produto, soma as quantidades do mês-base (mensal + avulsas),
   * desconta as sobras ativas e usa o valor unitário da última compra.
   *
   * Sugestão = max(0, quantidade comprada no mês-base - sobra ativa).
   * Itens que a sobra cobre totalmente vão para "Já tem em casa" e não
   * entram no total estimado.
   */
  function calcularSugestao(compras, dataReferencia, sobras) {
    var referencia = referenciaSugestao(compras, dataReferencia);
    if (!referencia.mes) {
      return {
        referencia: null,
        baseMesAnterior: false,
        fallback: false,
        itens: [],
        jaTemEmCasa: [],
        total: 0
      };
    }

    var menorPrecoPorChave = {};
    var doMes = comprasDoMes(compras, referencia.mes);
    var porChave = {};

    // Coleta menor preço em todo o histórico
    (compras || []).forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (!chave) return;
        var valor = Number(item.valorUnitario) || 0;
        if (valor > 0) {
          if (menorPrecoPorChave[chave] == null || valor < menorPrecoPorChave[chave]) {
            menorPrecoPorChave[chave] = valor;
          }
        }
      });
    });

    doMes.forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = utils.normalizar(item.nome);
        if (!chave) return;

        if (!porChave[chave]) {
          porChave[chave] = {
            chave: chave,
            nome: item.nome,
            unidade: item.unidade || 'un',
            quantidade: 0,
            valorUnitario: 0,
            ultimaCompraData: null
          };
        }

        var qtd = Number(item.quantidade) || 0;
        var unidItem = item.unidade || 'un';

        // Conversão coerente de unidades compatíveis
        if (porChave[chave].unidade === 'kg' && unidItem === 'g') {
          qtd = qtd / 1000;
        } else if (porChave[chave].unidade === 'g' && unidItem === 'kg') {
          porChave[chave].unidade = 'kg';
          porChave[chave].quantidade = porChave[chave].quantidade / 1000;
        } else if (porChave[chave].unidade === 'l' && unidItem === 'ml') {
          qtd = qtd / 1000;
        } else if (porChave[chave].unidade === 'ml' && unidItem === 'l') {
          porChave[chave].unidade = 'l';
          porChave[chave].quantidade = porChave[chave].quantidade / 1000;
        }

        porChave[chave].quantidade += qtd;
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
        if (item.unidade) porChave[chave].unidade = item.unidade;
      });
    });

    var sobrasPorChave = sobrasAtivasPorChave(sobras);

    var todos = Object.keys(porChave).map(function (chave) {
      var item = porChave[chave];
      var quantidadeComprada = utils.arredondar(item.quantidade, 3);
      var sobra = utils.arredondar(sobrasPorChave[chave] || 0, 3);
      var quantidade = utils.arredondar(Math.max(0, quantidadeComprada - sobra), 3);
      var valorUnitario = utils.arredondar(item.valorUnitario, 2);
      var menorPreco = menorPrecoPorChave[chave] != null
        ? utils.arredondar(menorPrecoPorChave[chave], 2)
        : valorUnitario;

      return {
        chave: chave,
        nome: item.nome,
        unidade: item.unidade || 'un',
        quantidade: quantidade,
        quantidadeComprada: quantidadeComprada,
        sobra: sobra,
        valorUnitario: valorUnitario,
        menorPreco: menorPreco,
        ultimaCompraData: item.ultimaCompraData,
        subtotal: utils.arredondar(quantidade * valorUnitario, 2)
      };
    }).filter(function (item) {
      return item.quantidadeComprada > 0;
    }).sort(function (a, b) {
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });

    var itens = todos.filter(function (item) {
      return item.quantidade > 0;
    });
    var jaTemEmCasa = todos.filter(function (item) {
      return item.quantidade <= 0;
    });

    var total = itens.reduce(function (soma, item) {
      return soma + item.subtotal;
    }, 0);

    return {
      referencia: referencia.mes,
      baseMesAnterior: referencia.baseMesAnterior,
      fallback: referencia.fallback,
      itens: itens,
      jaTemEmCasa: jaTemEmCasa,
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
    sobrasDoMes: sobrasDoMes,
    sobrasAtivasPorChave: sobrasAtivasPorChave,
    referenciaSugestao: referenciaSugestao,
    calcularSugestao: calcularSugestao,
    totalSugestao: totalSugestao
  };
});
