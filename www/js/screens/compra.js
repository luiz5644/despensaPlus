/*
 * despensaPlus - tela Nova compra / Editar compra
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var sugestao = D.sugestao;
  var ui = D.ui;

  var rascunho = null;
  var idEmEdicao = null;

  function render(el, ctx) {
    var id = ctx.params[0];
    var editando = Boolean(id && id !== 'nova');
    var compra = editando ? storage.obterCompra(id) : null;

    if (editando && !compra) {
      el.innerHTML = '<section class="tela tela--compra">' +
        ui.cabecalho('Compra não encontrada', 'Editar compra', '#/inicio') +
        ui.vazio({
          icone: 'alerta',
          titulo: 'Registro indisponível',
          texto: 'Esta compra pode ter sido excluída. Volte ao início para continuar.',
          acaoHtml: '<a class="botao botao--secundario" href="#/inicio">Voltar ao início</a>'
        }) +
      '</section>';
      return;
    }

    var prefill = !editando ? D.prefillCompra : null;
    if (!editando) D.prefillCompra = null;

    idEmEdicao = null;

    if (editando) {
      rascunho = {
        id: compra.id,
        data: compra.data,
        tipo: compra.tipo,
        itens: compra.itens.map(function (item) {
          return {
            id: item.id,
            produtoId: item.produtoId,
            nome: item.nome,
            quantidade: item.quantidade,
            valorUnitario: item.valorUnitario
          };
        }),
        criadoEm: compra.criadoEm
      };
    } else {
      rascunho = {
        id: null,
        data: prefill && utils.dataValidaISO(prefill.data) ? prefill.data : utils.hojeISO(),
        tipo: prefill && prefill.tipo === 'avulsa' ? 'avulsa' : 'mensal',
        itens: prefill && Array.isArray(prefill.itens) ? prefill.itens.map(function (item) {
          return {
            id: utils.uid('item'),
            produtoId: item.produtoId || null,
            nome: item.nome,
            quantidade: Number(item.quantidade) || 0,
            valorUnitario: Number(item.valorUnitario) || 0
          };
        }) : [],
        criadoEm: null
      };
    }

    var voltarHash = editando ? '#/historico/' + utils.mesDeISO(rascunho.data) : '#/inicio';
    var acao = editando
      ? '<button type="button" class="botao-icone botao-icone--perigo" id="btn-excluir-compra" aria-label="Excluir compra">' +
          ui.icone('lixeira') + '</button>'
      : '';

    el.innerHTML = '<section class="tela tela--compra">' +
      ui.cabecalho(
        editando ? 'Editar compra' : 'Nova compra',
        editando ? 'Alterar registro' : 'Registrar compra',
        voltarHash,
        acao
      ) +
      (!editando ? (
        '<div class="cartao cartao--destaque cartao--foto-nota">' +
          '<div class="foto-nota__info">' +
            '<div class="foto-nota__icone">' + ui.icone('camera') + '</div>' +
            '<div class="foto-nota__texto">' +
              '<strong>Cadastrar por foto da nota</strong>' +
              '<p class="texto-ajuda">Fotografe o cupom fiscal para ler e preencher os itens automaticamente com IA.</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="botao botao--primario botao--bloco" id="btn-fotografar-nota">' +
            ui.icone('camera') + ' Fotografar nota fiscal' +
          '</button>' +
        '</div>'
      ) : '') +
      '<form id="form-compra" novalidate>' +
        '<div class="cartao">' +
          '<div class="campo">' +
            '<label for="data-compra">Data da compra</label>' +
            '<input id="data-compra" type="date" value="' + rascunho.data + '" required>' +
            '<span class="campo__ajuda" id="data-formatada">' + utils.formatarData(rascunho.data) + '</span>' +
          '</div>' +
          '<fieldset class="campo campo--fieldset">' +
            '<legend>Tipo de compra</legend>' +
            '<div class="segmentado" id="segmentado-tipo">' +
              opcaoTipo('mensal', 'Mensal', 'A compra grande do mês', rascunho.tipo) +
              opcaoTipo('avulsa', 'Avulsa', 'Quando um produto acaba', rascunho.tipo) +
            '</div>' +
          '</fieldset>' +
        '</div>' +

        '<div class="secao">' +
          '<div class="secao__cabecalho">' +
            '<h2>Itens da compra</h2>' +
            '<span class="contador" id="contador-itens"></span>' +
          '</div>' +
          '<div id="lista-itens"></div>' +
        '</div>' +

        '<div class="cartao cartao--form-item">' +
          '<h2 class="cartao__titulo" id="titulo-item">Adicionar item</h2>' +
          '<div class="campo">' +
            '<label for="nome-produto">Nome do produto</label>' +
            '<div class="campo__autocomplete">' +
              '<input id="nome-produto" type="text" autocomplete="off" autocapitalize="sentences" ' +
                'placeholder="Ex.: Arroz" enterkeyhint="next">' +
              '<div class="autocomplete" id="autocomplete-produtos" hidden></div>' +
            '</div>' +
            '<span class="campo__ajuda" id="ajuda-produto"></span>' +
            '<span class="campo__aviso" id="aviso-sobra" hidden></span>' +
          '</div>' +
          '<div class="campo-duplo">' +
            '<div class="campo">' +
              '<label for="quantidade">Quantidade</label>' +
              '<input id="quantidade" type="text" inputmode="decimal" placeholder="1,5" enterkeyhint="next">' +
              '<span class="campo__ajuda">Aceita decimais</span>' +
            '</div>' +
            '<div class="campo">' +
              '<label for="valor-unitario">Valor unitário (R$)</label>' +
              '<input id="valor-unitario" type="text" inputmode="decimal" placeholder="0,00" enterkeyhint="done">' +
              '<span class="campo__ajuda">Em reais</span>' +
            '</div>' +
          '</div>' +
          '<div class="total-item">' +
            '<span>Total do item</span>' +
            '<strong id="total-item">' + utils.formatarMoeda(0) + '</strong>' +
          '</div>' +
          '<div class="acoes-item">' +
            '<button type="button" class="botao botao--primario botao--bloco" id="btn-salvar-item">Adicionar item</button>' +
            '<button type="button" class="botao botao--texto botao--bloco" id="btn-cancelar-item" hidden>Cancelar edição</button>' +
          '</div>' +
        '</div>' +

        '<button type="submit" class="botao botao--primario botao--bloco botao--grande botao-salvar-inline" ' +
          'id="btn-salvar-compra-inline">' + ui.icone('check') + ' Salvar compra</button>' +
      '</form>' +

      '<div class="barra-salvar">' +
        '<div class="barra-salvar__total">' +
          '<span>Total da compra</span>' +
          '<strong id="total-compra">' + utils.formatarMoeda(0) + '</strong>' +
        '</div>' +
        '<button type="submit" form="form-compra" class="botao botao--primario" id="btn-salvar-compra">Salvar compra</button>' +
      '</div>' +
    '</section>';

    configurar(el, ctx, editando);
  }

  function opcaoTipo(valor, titulo, ajuda, ativo) {
    return '<label class="segmentado__opcao' + (ativo === valor ? ' segmentado__opcao--ativa' : '') + '">' +
      '<input type="radio" name="tipo" value="' + valor + '"' + (ativo === valor ? ' checked' : '') + '>' +
      '<span>' + titulo + '<small>' + ajuda + '</small></span>' +
    '</label>';
  }

  function configurar(el, ctx, editando) {
    var form = el.querySelector('#form-compra');
    var inputData = el.querySelector('#data-compra');
    var dataFormatada = el.querySelector('#data-formatada');
    var segmentado = el.querySelector('#segmentado-tipo');
    var lista = el.querySelector('#lista-itens');
    var contador = el.querySelector('#contador-itens');
    var nomeInput = el.querySelector('#nome-produto');
    var qtdInput = el.querySelector('#quantidade');
    var valorInput = el.querySelector('#valor-unitario');
    var totalItemEl = el.querySelector('#total-item');
    var totalCompraEl = el.querySelector('#total-compra');
    var autocomplete = el.querySelector('#autocomplete-produtos');
    var ajudaProduto = el.querySelector('#ajuda-produto');
    var avisoSobra = el.querySelector('#aviso-sobra');
    var tituloItem = el.querySelector('#titulo-item');
    var btnSalvarItem = el.querySelector('#btn-salvar-item');
    var btnCancelarItem = el.querySelector('#btn-cancelar-item');

    var sobrasPorChave = {};
    storage.listarSobras({ status: 'ativa' }).forEach(function (sobra) {
      sobrasPorChave[sobra.chave] = sobra;
    });

    function produtos() {
      return storage.listarProdutos();
    }

    function atualizarSegmentado() {
      segmentado.querySelectorAll('.segmentado__opcao').forEach(function (rotulo) {
        var input = rotulo.querySelector('input');
        rotulo.classList.toggle('segmentado__opcao--ativa', input.checked);
      });
    }

    function atualizarTotais() {
      var total = sugestao.totalCompra({ itens: rascunho.itens });
      totalCompraEl.textContent = utils.formatarMoeda(total);
      var quantidade = rascunho.itens.length;
      contador.textContent = quantidade + ' ' + utils.plural(quantidade, 'item', 'itens');
    }

    function renderizarItens() {
      if (!rascunho.itens.length) {
        lista.innerHTML = '<p class="lista-vazia">Nenhum item adicionado. Preencha o formulário abaixo.</p>';
        atualizarTotais();
        return;
      }

      lista.innerHTML = rascunho.itens.map(function (item) {
        var subtotal = sugestao.totalItem(item);
        var emEdicao = item.id === idEmEdicao;
        var nomeSeguro = utils.escapeHtml(item.nome);

        return '<div class="item-compra' + (emEdicao ? ' item-compra--editando' : '') + '">' +
          '<div class="item-compra__info">' +
            '<strong>' + nomeSeguro + '</strong>' +
            '<span>' + utils.formatarQuantidade(item.quantidade) + ' × ' +
              utils.formatarMoeda(item.valorUnitario) + '</span>' +
          '</div>' +
          '<strong class="item-compra__total">' + utils.formatarMoeda(subtotal) + '</strong>' +
          '<div class="item-compra__acoes">' +
            '<button type="button" class="botao-icone" data-editar="' + item.id +
              '" aria-label="Editar ' + nomeSeguro + '">' + ui.icone('editar') + '</button>' +
            '<button type="button" class="botao-icone botao-icone--perigo" data-excluir="' + item.id +
              '" aria-label="Excluir ' + nomeSeguro + '">' + ui.icone('lixeira') + '</button>' +
          '</div>' +
        '</div>';
      }).join('');

      atualizarTotais();
    }

    function atualizarTotalItem() {
      var quantidade = utils.parseNumero(qtdInput.value);
      var valor = utils.parseNumero(valorInput.value);
      if (!Number.isFinite(quantidade)) quantidade = 0;
      if (!Number.isFinite(valor)) valor = 0;
      totalItemEl.textContent = utils.formatarMoeda(quantidade * valor);
    }

    function atualizarAjudaProduto() {
      var texto = nomeInput.value.trim();
      if (!texto) {
        ajudaProduto.textContent = '';
        if (avisoSobra) {
          avisoSobra.hidden = true;
          avisoSobra.textContent = '';
        }
        return;
      }

      var chave = utils.normalizar(texto);
      var existente = produtos().filter(function (produto) {
        return produto.chave === chave;
      })[0];

      ajudaProduto.textContent = existente
        ? 'Produto já cadastrado como "' + existente.nome + '".'
        : 'Novo produto — será cadastrado ao adicionar o item.';

      var sobra = sobrasPorChave[chave];
      if (avisoSobra) {
        if (sobra) {
          avisoSobra.hidden = false;
          avisoSobra.textContent = 'Você ainda tem ' +
            utils.formatarQuantidade(sobra.quantidade) + ' de ' + sobra.nome + ' em casa.';
        } else {
          avisoSobra.hidden = true;
          avisoSobra.textContent = '';
        }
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

    function limparFormularioItem() {
      idEmEdicao = null;
      nomeInput.value = '';
      qtdInput.value = '';
      valorInput.value = '';
      tituloItem.textContent = 'Adicionar item';
      btnSalvarItem.textContent = 'Adicionar item';
      btnCancelarItem.hidden = true;
      ajudaProduto.textContent = '';
      if (avisoSobra) {
        avisoSobra.hidden = true;
        avisoSobra.textContent = '';
      }
      esconderSugestoes();
      atualizarTotalItem();
      renderizarItens();
    }

    function iniciarEdicao(itemId) {
      var item = rascunho.itens.filter(function (registro) {
        return registro.id === itemId;
      })[0];
      if (!item) return;

      idEmEdicao = itemId;
      nomeInput.value = item.nome;
      qtdInput.value = utils.formatarQuantidade(item.quantidade);
      valorInput.value = Number(item.valorUnitario).toFixed(2).replace('.', ',');
      tituloItem.textContent = 'Editar item';
      btnSalvarItem.textContent = 'Salvar item';
      btnCancelarItem.hidden = false;
      atualizarAjudaProduto();
      atualizarTotalItem();
      renderizarItens();

      var cartao = el.querySelector('.cartao--form-item');
      if (cartao && cartao.scrollIntoView) {
        cartao.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      nomeInput.focus();
    }

    function excluirItem(itemId) {
      var item = rascunho.itens.filter(function (registro) {
        return registro.id === itemId;
      })[0];
      if (!item) return;

      rascunho.itens = rascunho.itens.filter(function (registro) {
        return registro.id !== itemId;
      });

      if (idEmEdicao === itemId) {
        limparFormularioItem();
      } else {
        renderizarItens();
      }

      ui.toast('Item removido da compra.');
    }

    function adicionarItem() {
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

      var valor = utils.parseNumero(valorInput.value);
      if (!Number.isFinite(valor) || valor < 0) {
        ui.toast('Informe um valor unitário válido.', 'erro');
        valorInput.focus();
        return;
      }

      var produto = storage.garantirProduto(nome);
      var eraEdicao = Boolean(idEmEdicao);

      var item = {
        id: idEmEdicao || utils.uid('item'),
        produtoId: produto ? produto.id : null,
        nome: produto ? produto.nome : nome,
        quantidade: utils.arredondar(quantidade, 3),
        valorUnitario: utils.arredondar(valor, 2)
      };

      if (eraEdicao) {
        var indice = -1;
        for (var i = 0; i < rascunho.itens.length; i += 1) {
          if (rascunho.itens[i].id === idEmEdicao) {
            indice = i;
            break;
          }
        }
        if (indice >= 0) {
          rascunho.itens[indice] = item;
        } else {
          rascunho.itens.push(item);
        }
      } else {
        rascunho.itens.push(item);
      }

      limparFormularioItem();
      ui.toast(eraEdicao ? 'Item atualizado.' : 'Item adicionado.');
      nomeInput.focus();
    }

    // --- Eventos ---

    segmentado.addEventListener('change', function (evento) {
      if (evento.target && evento.target.name === 'tipo') {
        rascunho.tipo = evento.target.value;
        atualizarSegmentado();
      }
    });

    inputData.addEventListener('change', function () {
      if (utils.dataValidaISO(inputData.value)) {
        rascunho.data = inputData.value;
        dataFormatada.textContent = utils.formatarData(inputData.value);
      } else {
        ui.toast('Escolha uma data válida.', 'erro');
        inputData.value = rascunho.data;
        dataFormatada.textContent = utils.formatarData(rascunho.data);
      }
    });

    qtdInput.addEventListener('input', atualizarTotalItem);
    valorInput.addEventListener('input', atualizarTotalItem);

    qtdInput.addEventListener('blur', function () {
      var quantidade = utils.parseNumero(qtdInput.value);
      if (Number.isFinite(quantidade) && quantidade > 0) {
        qtdInput.value = utils.formatarQuantidade(quantidade);
      }
      atualizarTotalItem();
    });

    valorInput.addEventListener('blur', function () {
      var valor = utils.parseNumero(valorInput.value);
      if (Number.isFinite(valor)) {
        valorInput.value = valor.toFixed(2).replace('.', ',');
      }
      atualizarTotalItem();
    });

    nomeInput.addEventListener('input', function () {
      atualizarAjudaProduto();
      mostrarSugestoes();
    });

    nomeInput.addEventListener('focus', mostrarSugestoes);
    nomeInput.addEventListener('blur', function () {
      setTimeout(esconderSugestoes, 180);
    });

    nomeInput.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape') {
        esconderSugestoes();
      } else if (evento.key === 'Enter') {
        evento.preventDefault();
        qtdInput.focus();
      }
    });

    qtdInput.addEventListener('keydown', function (evento) {
      if (evento.key === 'Enter') {
        evento.preventDefault();
        valorInput.focus();
      }
    });

    valorInput.addEventListener('keydown', function (evento) {
      if (evento.key === 'Enter') {
        evento.preventDefault();
        adicionarItem();
      }
    });

    autocomplete.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-produto-id]');
      if (!botao) return;
      var produto = produtos().filter(function (registro) {
        return registro.id === botao.getAttribute('data-produto-id');
      })[0];
      if (!produto) return;
      nomeInput.value = produto.nome;
      atualizarAjudaProduto();
      esconderSugestoes();
      qtdInput.focus();
    });

    lista.addEventListener('click', function (evento) {
      var editar = evento.target.closest('[data-editar]');
      var excluir = evento.target.closest('[data-excluir]');
      if (editar) iniciarEdicao(editar.getAttribute('data-editar'));
      if (excluir) excluirItem(excluir.getAttribute('data-excluir'));
    });

    btnSalvarItem.addEventListener('click', adicionarItem);
    btnCancelarItem.addEventListener('click', function () {
      limparFormularioItem();
      nomeInput.focus();
    });

    form.addEventListener('submit', function (evento) {
      evento.preventDefault();

      if (!utils.dataValidaISO(inputData.value)) {
        ui.toast('Informe a data da compra.', 'erro');
        inputData.focus();
        return;
      }

      if (!rascunho.itens.length) {
        ui.toast('Adicione pelo menos um item antes de salvar.', 'erro');
        nomeInput.focus();
        return;
      }

      var tipoSelecionado = form.querySelector('input[name="tipo"]:checked');

      try {
        var salva = storage.salvarCompra({
          id: rascunho.id || undefined,
          data: inputData.value,
          tipo: tipoSelecionado ? tipoSelecionado.value : rascunho.tipo,
          itens: rascunho.itens,
          criadoEm: rascunho.criadoEm
        });

        var mensagem = editando ? 'Compra atualizada.' : 'Compra salva com sucesso.';
        if (salva.sobrasArquivadas) {
          mensagem += ' ' + salva.sobrasArquivadas + ' ' +
            utils.plural(salva.sobrasArquivadas, 'sobra arquivada', 'sobras arquivadas') + '.';
        }
        ui.toast(mensagem);
        ctx.navegar(editando
          ? '#/historico/' + utils.mesDeISO(inputData.value)
          : '#/inicio');
      } catch (erro) {
        ui.toast(erro.message || 'Não foi possível salvar a compra.', 'erro');
      }
    });

    var btnFotografar = el.querySelector('#btn-fotografar-nota');
    if (btnFotografar) {
      btnFotografar.addEventListener('click', async function () {
        var loading = null;
        try {
          var foto = await D.ocr.capturarFoto();
          if (!foto || !foto.base64) return;

          loading = ui.mostrarCarregando('Lendo a nota fiscal...');
          var dadosNota = await D.ocr.enviarParaOcr(foto.base64, foto.mimeType);
          loading.fechar();

          if (!dadosNota || !dadosNota.itens || !dadosNota.itens.length) {
            ui.toast('Nenhum produto foi detectado na foto. Tente novamente ou cadastre manualmente.', 'erro');
            return;
          }

          D.rascunhoNota = dadosNota;
          ctx.navegar('#/compra/revisao-nota');
        } catch (erro) {
          if (loading) loading.fechar();
          if (erro && erro.cancelado) return;

          var msg = erro && erro.message ? erro.message : 'Falha ao processar a nota fiscal.';
          ui.abrirModal('Não foi possível ler a nota',
            '<p class="texto-ajuda">' + utils.escapeHtml(msg) + '</p>' +
            '<p class="texto-ajuda">Você pode tentar tirar outra foto com mais iluminação ou continuar com o cadastro manual.</p>' +
            '<div class="modal__acoes">' +
              '<button type="button" class="botao botao--primario botao--bloco" data-fechar>Cadastrar manualmente</button>' +
            '</div>'
          );
        }
      });
    }

    var btnExcluirCompra = el.querySelector('#btn-excluir-compra');
    if (btnExcluirCompra) {
      btnExcluirCompra.addEventListener('click', async function () {
        var confirmou = await ui.confirmar({
          titulo: 'Excluir compra?',
          mensagem: 'A compra de ' + utils.formatarData(rascunho.data) +
            ' e todos os seus itens serão apagados. Esta ação não pode ser desfeita.',
          textoConfirmar: 'Excluir',
          perigoso: true
        });
        if (!confirmou) return;

        storage.excluirCompra(rascunho.id);
        ui.toast('Compra excluída.');
        ctx.navegar('#/historico/' + utils.mesDeISO(rascunho.data));
      });
    }

    // Estado inicial
    atualizarSegmentado();
    atualizarTotalItem();
    renderizarItens();
  }

  D.telas = D.telas || {};
  D.telas.compra = { render: render };
})(window.Despensa);
