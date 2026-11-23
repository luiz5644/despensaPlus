/*
 * despensaPlus - tela de Revisão da Nota Fiscal
 * Permite ao usuário conferir e ajustar cada item antes de salvar a compra.
 * Vincula produtos por apelidos e similaridade de texto, alertando sobre divergências de totais.
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var ui = D.ui;

  function render(el, ctx) {
    var dadosNota = D.rascunhoNota;

    if (!dadosNota || !Array.isArray(dadosNota.itens) || !dadosNota.itens.length) {
      el.innerHTML = '<section class="tela tela--revisao">' +
        ui.cabecalho('Revisão da nota', 'Nenhuma nota em análise', '#/compra/nova') +
        ui.vazio({
          icone: 'alerta',
          titulo: 'Nenhuma nota para revisar',
          texto: 'Fotografe uma nota fiscal na tela de Nova Compra ou faça o cadastro manual.',
          acaoHtml: '<a class="botao botao--secundario" href="#/compra/nova">Voltar para Nova Compra</a>'
        }) +
      '</section>';
      return;
    }

    var produtosExistentes = storage.listarProdutos();
    var apelidos = storage.listarApelidos();

    // Normalização inicial dos itens da nota com sugestão de vínculo
    var itens = dadosNota.itens.map(function (itemBruto, index) {
      var nomeCupom = String(itemBruto.nome_cupom || itemBruto.nome || '').trim();
      var nomeSugerido = String(itemBruto.nome_sugerido || nomeCupom).trim();
      var vinculo = storage.sugerirVinculoProduto(nomeCupom, nomeSugerido);

      var produtoId = vinculo.produto ? vinculo.produto.id : null;
      var produtoNome = vinculo.produto ? vinculo.produto.nome : nomeSugerido;

      return {
        id: utils.uid('rev_item'),
        nomeCupom: nomeCupom,
        nomeSugerido: nomeSugerido,
        produtoId: produtoId,
        produtoNome: produtoNome,
        origemVinculo: vinculo.origem, // 'apelido' | 'exato' | 'similaridade' | 'novo'
        quantidade: Number(itemBruto.quantidade) || 1,
        unidade: itemBruto.unidade || 'un',
        valorUnitario: Number(itemBruto.valor_unitario) || 0,
        valorTotal: Number(itemBruto.valor_total) || ((Number(itemBruto.quantidade) || 1) * (Number(itemBruto.valor_unitario) || 0))
      };
    });

    var dataNota = utils.dataValidaISO(dadosNota.data) ? dadosNota.data : utils.hojeISO();
    var estabelecimento = dadosNota.estabelecimento || '';
    var totalNotaImpresso = Number.isFinite(dadosNota.total_nota) ? dadosNota.total_nota : null;
    var tipoCompra = 'mensal';

    function calcularSomaItens() {
      var soma = itens.reduce(function (total, item) {
        var sub = Number(item.quantidade) * Number(item.valorUnitario);
        return total + (Number.isFinite(sub) ? sub : 0);
      }, 0);
      return utils.arredondar(soma, 2);
    }

    var html = '<section class="tela tela--revisao">' +
      ui.cabecalho('Conferir nota fiscal', estabelecimento || 'Itens identificados', '#/compra/nova') +
      '<form id="form-revisao" novalidate>' +
        '<div class="cartao">' +
          '<div class="campo">' +
            '<label for="revisao-data">Data da compra</label>' +
            '<input id="revisao-data" type="date" value="' + dataNota + '" required>' +
            '<span class="campo__ajuda" id="revisao-data-formatada">' + utils.formatarData(dataNota) + '</span>' +
          '</div>' +
          (estabelecimento ? '<div class="campo"><label>Estabelecimento</label><input type="text" value="' +
            utils.escapeHtml(estabelecimento) + '" id="revisao-estabelecimento"></div>' : '') +
          '<fieldset class="campo campo--fieldset">' +
            '<legend>Tipo de compra</legend>' +
            '<div class="segmentado" id="revisao-tipo">' +
              '<label class="segmentado__opcao segmentado__opcao--ativa">' +
                '<input type="radio" name="revisao-tipo-radio" value="mensal" checked>' +
                '<span>Mensal<small>A compra grande do mês</small></span>' +
              '</label>' +
              '<label class="segmentado__opcao">' +
                '<input type="radio" name="revisao-tipo-radio" value="avulsa">' +
                '<span>Avulsa<small>Quando um produto acaba</small></span>' +
              '</label>' +
            '</div>' +
          '</fieldset>' +
        '</div>' +

        '<div id="banner-divergencia"></div>' +

        '<div class="secao">' +
          '<div class="secao__cabecalho">' +
            '<h2>Itens da nota (' + itens.length + ')</h2>' +
            '<button type="button" class="botao--link" id="btn-adicionar-linha">' + ui.icone('mais') + ' Adicionar linha</button>' +
          '</div>' +
          '<p class="texto-ajuda">Confira o produto vinculado ao app. As ligações confirmadas serão lembradas automaticamente nas próximas notas.</p>' +
          '<div id="lista-revisao-itens" class="lista-revisao-itens"></div>' +
        '</div>' +

        '<div class="cartao total-nota-bloco">' +
          '<div class="total-linha">' +
            '<span>Soma calculada dos itens</span>' +
            '<strong id="total-calculado">' + utils.formatarMoeda(calcularSomaItens()) + '</strong>' +
          '</div>' +
          (totalNotaImpresso !== null ? (
            '<div class="total-linha total-linha--impresso">' +
              '<span>Total impresso na nota</span>' +
              '<strong id="total-impresso">' + utils.formatarMoeda(totalNotaImpresso) + '</strong>' +
            '</div>'
          ) : '') +
        '</div>' +

        '<div class="acoes-revisao">' +
          '<button type="submit" class="botao botao--primario botao--bloco botao--grande" id="btn-salvar-nota">' +
            ui.icone('check') + ' Salvar compra' +
          '</button>' +
          '<a class="botao botao--texto botao--bloco" href="#/compra/nova">Descartar nota</a>' +
        '</div>' +
      '</form>' +
    '</section>';

    el.innerHTML = html;

    configurar(el, ctx, itens, dataNota, totalNotaImpresso, produtosExistentes);
  }

  function badgeOrigem(origem) {
    if (origem === 'apelido') {
      return '<span class="badge-vinculo badge-vinculo--apelido" title="Reconhecido pelo histórico de apelidos">Apelido salvo</span>';
    }
    if (origem === 'exato') {
      return '<span class="badge-vinculo badge-vinculo--exato" title="Nome exato encontrado nos produtos cadastrados">Exato</span>';
    }
    if (origem === 'similaridade') {
      return '<span class="badge-vinculo badge-vinculo--similar" title="Ligado por similaridade de texto">Sugerido</span>';
    }
    return '<span class="badge-vinculo badge-vinculo--novo" title="Novo produto a ser cadastrado">Novo</span>';
  }

  function configurar(el, ctx, itens, dataNota, totalNotaImpresso, produtosExistentes) {
    var form = el.querySelector('#form-revisao');
    var inputData = el.querySelector('#revisao-data');
    var dataFormatada = el.querySelector('#revisao-data-formatada');
    var containerItens = el.querySelector('#lista-revisao-itens');
    var totalCalculadoEl = el.querySelector('#total-calculado');
    var bannerDivergencia = el.querySelector('#banner-divergencia');
    var segmentado = el.querySelector('#revisao-tipo');
    var btnAddLinha = el.querySelector('#btn-adicionar-linha');

    function atualizarTotais() {
      var soma = itens.reduce(function (total, item) {
        var sub = Number(item.quantidade) * Number(item.valorUnitario);
        return total + (Number.isFinite(sub) ? sub : 0);
      }, 0);
      soma = utils.arredondar(soma, 2);
      totalCalculadoEl.textContent = utils.formatarMoeda(soma);

      if (totalNotaImpresso !== null) {
        var diferenca = Math.abs(soma - totalNotaImpresso);
        if (diferenca > 0.05) {
          bannerDivergencia.innerHTML =
            '<div class="aviso-alerta aviso-alerta--divergencia">' +
              ui.icone('alerta') +
              '<div>' +
                '<strong>A soma não bate com o total da nota. Confira os itens</strong>' +
                '<p>Soma calculada: ' + utils.formatarMoeda(soma) +
                ' | Impresso: ' + utils.formatarMoeda(totalNotaImpresso) +
                ' (diferença de ' + utils.formatarMoeda(diferenca) + ')</p>' +
              '</div>' +
            '</div>';
        } else {
          bannerDivergencia.innerHTML = '';
        }
      }
    }

    function renderizarItens() {
      if (!itens.length) {
        containerItens.innerHTML = '<p class="lista-vazia">Nenhum item na nota. Use "Adicionar linha" acima.</p>';
        atualizarTotais();
        return;
      }

      containerItens.innerHTML = itens.map(function (item, index) {
        var subtotal = utils.arredondar(Number(item.quantidade) * Number(item.valorUnitario), 2);
        var nomeCupomSafe = utils.escapeHtml(item.nomeCupom);
        var nomeProdSafe = utils.escapeHtml(item.produtoNome);

        return '<div class="item-revisao" data-index="' + index + '">' +
          '<div class="item-revisao__topo">' +
            '<div class="item-revisao__nomes">' +
              '<div class="item-revisao__cupom-linha">' +
                '<span class="rotulo-cupom">Cupom:</span> ' +
                '<code>' + (nomeCupomSafe || '(sem texto)') + '</code>' +
                badgeOrigem(item.origemVinculo) +
              '</div>' +
              '<div class="campo campo--compacto">' +
                '<label for="prod-vinculo-' + index + '">Produto no app:</label>' +
                '<input type="text" id="prod-vinculo-' + index + '" class="input-produto-vinculo" ' +
                  'value="' + nomeProdSafe + '" data-prod-index="' + index + '" placeholder="Ex.: Arroz 5kg">' +
              '</div>' +
            '</div>' +
            '<button type="button" class="botao-icone botao-icone--perigo" data-remover-index="' + index +
              '" aria-label="Remover linha">' + ui.icone('lixeira') + '</button>' +
          '</div>' +
          '<div class="item-revisao__grid">' +
            '<div class="campo">' +
              '<label>Qtd</label>' +
              '<input type="text" inputmode="decimal" class="input-qtd" data-qtd-index="' + index + '" ' +
                'value="' + utils.formatarQuantidade(item.quantidade) + '">' +
            '</div>' +
            '<div class="campo">' +
              '<label>Unid.</label>' +
              '<select class="select-unidade" data-unid-index="' + index + '">' +
                opcaoSelect('un', 'un', item.unidade) +
                opcaoSelect('kg', 'kg', item.unidade) +
                opcaoSelect('g', 'g', item.unidade) +
                opcaoSelect('l', 'l', item.unidade) +
                opcaoSelect('ml', 'ml', item.unidade) +
                opcaoSelect('pct', 'pct', item.unidade) +
                opcaoSelect('cx', 'cx', item.unidade) +
              '</select>' +
            '</div>' +
            '<div class="campo">' +
              '<label>Valor Un. (R$)</label>' +
              '<input type="text" inputmode="decimal" class="input-valor" data-valor-index="' + index + '" ' +
                'value="' + Number(item.valorUnitario).toFixed(2).replace('.', ',') + '">' +
            '</div>' +
            '<div class="item-revisao__subtotal">' +
              '<label>Total</label>' +
              '<strong data-subtotal-index="' + index + '">' + utils.formatarMoeda(subtotal) + '</strong>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      atualizarTotais();
    }

    function opcaoSelect(valor, texto, atual) {
      return '<option value="' + valor + '"' + (atual === valor ? ' selected' : '') + '>' + texto + '</option>';
    }

    // Eventos na lista de itens
    containerItens.addEventListener('input', function (e) {
      var target = e.target;
      var index;

      if (target.hasAttribute('data-qtd-index')) {
        index = Number(target.getAttribute('data-qtd-index'));
        var qtd = utils.parseNumero(target.value);
        itens[index].quantidade = Number.isFinite(qtd) && qtd > 0 ? qtd : 0;
      } else if (target.hasAttribute('data-valor-index')) {
        index = Number(target.getAttribute('data-valor-index'));
        var val = utils.parseNumero(target.value);
        itens[index].valorUnitario = Number.isFinite(val) && val >= 0 ? val : 0;
      } else if (target.hasAttribute('data-prod-index')) {
        index = Number(target.getAttribute('data-prod-index'));
        itens[index].produtoNome = target.value.trim();
        itens[index].origemVinculo = 'novo';
      }

      if (index != null && itens[index]) {
        var sub = utils.arredondar(itens[index].quantidade * itens[index].valorUnitario, 2);
        var subEl = containerItens.querySelector('[data-subtotal-index="' + index + '"]');
        if (subEl) subEl.textContent = utils.formatarMoeda(sub);
        atualizarTotais();
      }
    });

    containerItens.addEventListener('change', function (e) {
      if (e.target.hasAttribute('data-unid-index')) {
        var idx = Number(e.target.getAttribute('data-unid-index'));
        if (itens[idx]) {
          itens[idx].unidade = e.target.value;
        }
      }
    });

    containerItens.addEventListener('click', function (e) {
      var btnRemover = e.target.closest('[data-remover-index]');
      if (btnRemover) {
        var idx = Number(btnRemover.getAttribute('data-remover-index'));
        if (itens[idx]) {
          var nome = itens[idx].produtoNome || itens[idx].nomeCupom;
          itens.splice(idx, 1);
          renderizarItens();
          ui.toast('Item removido: ' + nome);
        }
      }
    });

    // Botão Adicionar Linha
    btnAddLinha.addEventListener('click', function () {
      itens.push({
        id: utils.uid('rev_item'),
        nomeCupom: '',
        nomeSugerido: '',
        produtoId: null,
        produtoNome: '',
        origemVinculo: 'novo',
        quantidade: 1,
        unidade: 'un',
        valorUnitario: 0,
        valorTotal: 0
      });
      renderizarItens();
      var inputs = containerItens.querySelectorAll('.input-produto-vinculo');
      if (inputs.length) {
        inputs[inputs.length - 1].focus();
      }
    });

    // Tipo de compra
    segmentado.addEventListener('change', function (e) {
      if (e.target && e.target.name === 'revisao-tipo-radio') {
        segmentado.querySelectorAll('.segmentado__opcao').forEach(function (opt) {
          var input = opt.querySelector('input');
          opt.classList.toggle('segmentado__opcao--ativa', input.checked);
        });
      }
    });

    // Data
    inputData.addEventListener('change', function () {
      if (utils.dataValidaISO(inputData.value)) {
        dataFormatada.textContent = utils.formatarData(inputData.value);
      } else {
        ui.toast('Data inválida.', 'erro');
        inputData.value = utils.hojeISO();
        dataFormatada.textContent = utils.formatarData(inputData.value);
      }
    });

    // Salvar Compra
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (!itens.length) {
        ui.toast('A nota fiscal precisa ter pelo menos um item válido.', 'erro');
        return;
      }

      var itensValidos = [];
      for (var i = 0; i < itens.length; i++) {
        var item = itens[i];
        var nomeFinal = String(item.produtoNome || item.nomeSugerido || item.nomeCupom).trim();
        if (!nomeFinal) {
          ui.toast('Preencha o nome do produto na linha ' + (i + 1) + '.', 'erro');
          return;
        }

        var qtd = Number(item.quantidade);
        if (!Number.isFinite(qtd) || qtd <= 0) {
          ui.toast('Quantidade inválida para "' + nomeFinal + '".', 'erro');
          return;
        }

        var val = Number(item.valorUnitario);
        if (!Number.isFinite(val) || val < 0) {
          ui.toast('Valor unitário inválido para "' + nomeFinal + '".', 'erro');
          return;
        }

        var prod = storage.garantirProduto(nomeFinal);
        if (item.nomeCupom) {
          storage.salvarApelido(item.nomeCupom, prod.id, prod.nome);
        }

        itensValidos.push({
          id: utils.uid('item'),
          produtoId: prod.id,
          nome: prod.nome,
          unidade: item.unidade || 'un',
          quantidade: utils.arredondar(qtd, 3),
          valorUnitario: utils.arredondar(val, 2)
        });
      }

      var radioAtivo = form.querySelector('input[name="revisao-tipo-radio"]:checked');
      var tipoFinal = radioAtivo ? radioAtivo.value : 'mensal';
      var dataFinal = inputData.value;

      try {
        var salva = storage.salvarCompra({
          data: dataFinal,
          tipo: tipoFinal,
          itens: itensValidos
        });

        D.rascunhoNota = null; // Limpa a nota após salvar

        var msg = 'Compra por nota salva com sucesso! (' + itensValidos.length + ' ' +
          utils.plural(itensValidos.length, 'item', 'itens') + ')';
        if (salva.sobrasArquivadas) {
          msg += ' · ' + salva.sobrasArquivadas + ' ' +
            utils.plural(salva.sobrasArquivadas, 'sobra arquivada', 'sobras arquivadas');
        }

        ui.toast(msg);
        ctx.navegar('#/historico/' + utils.mesDeISO(dataFinal));
      } catch (err) {
        ui.toast(err.message || 'Erro ao salvar a compra.', 'erro');
      }
    });

    renderizarItens();
  }

  D.telas = D.telas || {};
  D.telas['revisao-nota'] = { render: render };
})(window.Despensa);
