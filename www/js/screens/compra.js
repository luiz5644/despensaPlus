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
              '<strong>Cadastrar por foto da nota ou etiqueta</strong>' +
              '<p class="texto-ajuda">Fotografe o cupom fiscal ou a etiqueta de preço para preencher os itens com IA.</p>' +
            '</div>' +
          '</div>' +
          '<div class="foto-nota__acoes">' +
            '<button type="button" class="botao botao--primario" id="btn-fotografar-nota">' +
              ui.icone('camera') + ' Fotografar nota fiscal' +
            '</button>' +
            '<button type="button" class="botao botao--secundario" id="btn-fotografar-etiqueta">' +
              ui.icone('etiqueta') + ' Fotografar etiqueta' +
            '</button>' +
          '</div>' +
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

  function motivoCurtoEtiqueta(erro) {
    var codigo = erro && erro.codigo ? String(erro.codigo) : '';
    if (codigo === 'SEM_CONFIG') return 'A leitura por foto ainda não está configurada.';
    if (codigo === 'SEM_INTERNET') return 'Sem conexão com a internet.';
    if (codigo === 'TOKEN') return 'O token do Worker está inválido.';
    if (codigo === 'TIMEOUT') return 'A leitura demorou demais.';
    if (codigo === 'JSON') return 'Não foi possível interpretar a etiqueta.';
    if (codigo === 'NVIDIA' || codigo === 'REDE' || codigo === 'URL') {
      return 'O serviço de leitura está indisponível.';
    }
    return 'Não foi possível ler a etiqueta.';
  }

  function opcoesUnidade(selecionada) {
    return ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'].map(function (unidade) {
      return '<option value="' + unidade + '"' + (unidade === selecionada ? ' selected' : '') + '>' +
        unidade + '</option>';
    }).join('');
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

    function iniciarLeituraEtiqueta() {
      var loading = null;

      (async function () {
        try {
          var foto = await D.ocr.capturarFoto({
            ladoMaximo: D.ocr.LADO_MAXIMO_ETIQUETA || 1600,
            aoAvisar: function (mensagem) {
              ui.toast(mensagem, 'erro');
            }
          });
          if (!foto || !foto.base64) return;

          loading = ui.mostrarCarregando('Lendo a etiqueta...');
          var dados = await D.ocr.enviarParaOcr(foto.base64, foto.mimeType, { tipo: 'etiqueta' });
          loading.fechar();
          loading = null;

          abrirModalEtiqueta(D.etiqueta.normalizarResposta(dados), null);
        } catch (erro) {
          if (loading) {
            loading.fechar();
            loading = null;
          }
          if (erro && erro.cancelado) return;

          abrirModalEtiqueta(D.etiqueta.etiquetaVazia(), motivoCurtoEtiqueta(erro));
        }
      })();
    }

    function abrirModalEtiqueta(etiqueta, motivo) {
      var vinculo = D.etiqueta.sugerirProduto(etiqueta, storage);
      var produto = vinculo.produto;
      var nomeInicial = produto
        ? produto.nome
        : (etiqueta.nome_sugerido || etiqueta.nome_etiqueta || '');
      var precoInicial = D.etiqueta.precoEfetivo(etiqueta);
      var unidadeInicial = D.etiqueta.unidadeDe(etiqueta);
      var ean = etiqueta.codigo_barras_confiavel ? etiqueta.codigo_barras : null;

      var detalhes = [];
      if (etiqueta.marca) detalhes.push('Marca: ' + etiqueta.marca);
      if (etiqueta.embalagem) detalhes.push('Embalagem: ' + etiqueta.embalagem);

      var html = '<form id="form-etiqueta" novalidate>' +
        (motivo
          ? '<p class="texto-ajuda">' + utils.escapeHtml(motivo) +
            ' Preencha os campos abaixo ou cancele para usar o cadastro manual.</p>'
          : '') +
        (detalhes.length
          ? '<p class="texto-ajuda">' + utils.escapeHtml(detalhes.join(' · ')) + '</p>'
          : '') +
        '<div class="campo">' +
          '<label for="etiqueta-nome">Nome do produto</label>' +
          '<input id="etiqueta-nome" type="text" autocomplete="off" autocapitalize="sentences" ' +
            'enterkeyhint="next" value="' + utils.escapeHtml(nomeInicial) + '">' +
          (ean ? '<span class="campo__ajuda">Código de barras: ' + utils.escapeHtml(ean) + '</span>' : '') +
        '</div>' +
        '<div class="campo-duplo">' +
          '<div class="campo">' +
            '<label for="etiqueta-preco">Preço (R$)</label>' +
            '<input id="etiqueta-preco" type="text" inputmode="decimal" enterkeyhint="next" ' +
              'value="' + (precoInicial != null ? Number(precoInicial).toFixed(2).replace('.', ',') : '') + '">' +
          '</div>' +
          '<div class="campo">' +
            '<label for="etiqueta-quantidade">Quantidade</label>' +
            '<input id="etiqueta-quantidade" type="text" inputmode="decimal" enterkeyhint="done" value="1">' +
          '</div>' +
        '</div>' +
        '<div class="campo">' +
          '<label for="etiqueta-unidade">Unidade</label>' +
          '<select id="etiqueta-unidade">' + opcoesUnidade(unidadeInicial) + '</select>' +
        '</div>' +
        '<div id="etiqueta-aviso-preco"></div>' +
        '<div class="modal__acoes modal__acoes--coluna">' +
          '<button type="submit" class="botao botao--primario botao--bloco" id="btn-adicionar-etiqueta">' +
            'Adicionar à compra' +
          '</button>' +
          '<button type="button" class="botao botao--secundario botao--bloco" id="btn-adicionar-ler-outra">' +
            'Adicionar e ler outra etiqueta' +
          '</button>' +
          '<button type="button" class="botao botao--texto botao--bloco" id="btn-cancelar-etiqueta">' +
            'Cancelar' +
          '</button>' +
        '</div>' +
      '</form>';

      var modal = ui.abrirModal('Confirmar etiqueta', html);
      var form = modal.corpo.querySelector('#form-etiqueta');
      var etiquetaNome = modal.corpo.querySelector('#etiqueta-nome');
      var etiquetaPreco = modal.corpo.querySelector('#etiqueta-preco');
      var etiquetaQuantidade = modal.corpo.querySelector('#etiqueta-quantidade');
      var etiquetaUnidade = modal.corpo.querySelector('#etiqueta-unidade');
      var avisoPreco = modal.corpo.querySelector('#etiqueta-aviso-preco');

      function atualizarAvisoPreco() {
        if (!avisoPreco) return;

        var nome = etiquetaNome.value.trim();
        var preco = D.etiqueta.parsePreco(etiquetaPreco.value);
        var referencia = D.etiqueta.ultimoPrecoPago(storage.listarCompras(), nome);

        if (preco != null && referencia != null && D.etiqueta.precoMuitoDiferente(preco, referencia)) {
          var diferenca = preco - referencia;
          var percentual = Math.round((diferenca / referencia) * 100);
          avisoPreco.innerHTML = '<span class="campo__aviso">Último preço pago: ' +
            utils.formatarMoeda(referencia) + '. O preço lido está ' +
            (percentual >= 0 ? percentual + '% acima' : Math.abs(percentual) + '% abaixo') +
            '. Confira antes de adicionar.</span>';
        } else {
          avisoPreco.innerHTML = '';
        }
      }

      function adicionar(lerOutra) {
        var nome = etiquetaNome.value.trim();
        if (!nome) {
          ui.toast('Informe o nome do produto.', 'erro');
          etiquetaNome.focus();
          return;
        }

        var preco = D.etiqueta.parsePreco(etiquetaPreco.value);
        if (preco == null || preco < 0) {
          ui.toast('Informe um preço válido.', 'erro');
          etiquetaPreco.focus();
          return;
        }

        var quantidade = utils.parseNumero(etiquetaQuantidade.value);
        if (!Number.isFinite(quantidade) || quantidade <= 0) {
          ui.toast('Informe uma quantidade maior que zero.', 'erro');
          etiquetaQuantidade.focus();
          return;
        }

        var produtoFinal = storage.garantirProduto(nome, ean);
        if (ean && produtoFinal) storage.definirEanProduto(produtoFinal.id, ean);

        rascunho.itens.push({
          id: utils.uid('item'),
          produtoId: produtoFinal ? produtoFinal.id : null,
          nome: produtoFinal ? produtoFinal.nome : nome,
          unidade: etiquetaUnidade.value,
          quantidade: utils.arredondar(quantidade, 3),
          valorUnitario: utils.arredondar(preco, 2)
        });

        renderizarItens();
        ui.toast('Etiqueta adicionada à compra.');
        modal.fechar();

        if (lerOutra) iniciarLeituraEtiqueta();
      }

      form.addEventListener('submit', function (evento) {
        evento.preventDefault();
        adicionar(false);
      });

      modal.corpo.querySelector('#btn-adicionar-ler-outra').addEventListener('click', function () {
        adicionar(true);
      });
      modal.corpo.querySelector('#btn-cancelar-etiqueta').addEventListener('click', modal.fechar);

      etiquetaNome.addEventListener('input', atualizarAvisoPreco);
      etiquetaPreco.addEventListener('input', atualizarAvisoPreco);

      [etiquetaNome, etiquetaPreco, etiquetaQuantidade, etiquetaUnidade].forEach(function (campo) {
        campo.addEventListener('focus', function () {
          if (D.tecladoApp) D.tecladoApp.garantirVisivel(campo, { block: 'center' });
        });
      });

      atualizarAvisoPreco();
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
          var foto = await D.ocr.capturarFoto({
            ladoMaximo: D.ocr.LADO_MAXIMO_NOTA || 2200,
            aoAvisar: function (mensagem) {
              ui.toast(mensagem, 'erro');
            }
          });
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

    var btnFotografarEtiqueta = el.querySelector('#btn-fotografar-etiqueta');
    if (btnFotografarEtiqueta) {
      btnFotografarEtiqueta.addEventListener('click', iniciarLeituraEtiqueta);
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
