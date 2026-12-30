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
      '<div class="cartao compra-rapida" id="compra-rapida">' +
        '<h2>Adicionar rapidamente</h2>' +
        '<button type="button" class="botao botao--primario botao--bloco" id="btn-voz">🎙️ Falar produtos</button>' +
        '<p class="texto-ajuda" id="status-voz" role="status" aria-live="polite">Ex.: leite dois por cinco reais e cinquenta centavos.</p>' +
        '<div id="previa-voz" class="previa-voz" hidden>' +
          '<strong>Confira o que entendi</strong>' +
          '<p id="transcricao-voz" class="texto-ajuda"></p>' +
          '<div class="campo"><label for="voz-nome">Produto</label><input id="voz-nome" type="text"></div>' +
          '<div class="campo-duplo">' +
            '<div class="campo"><label for="voz-qtd">Quantidade</label><input id="voz-qtd" inputmode="decimal"></div>' +
            '<div class="campo"><label for="voz-preco">Preço unitário (R$)</label><input id="voz-preco" inputmode="decimal"></div>' +
          '</div>' +
          '<div id="alternativas-voz"></div>' +
          '<div class="acoes-item">' +
            '<button type="button" class="botao botao--primario" id="voz-confirmar">Confirmar item</button>' +
            '<button type="button" class="botao botao--texto" id="voz-descartar">Descartar</button>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="botao botao--texto" id="btn-desfazer-rapido" hidden>Desfazer último</button>' +
        '<div id="atalhos-produtos"></div>' +
      '</div>' +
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
              '<input id="quantidade" type="text" inputmode="decimal" value="1" placeholder="1,5" enterkeyhint="next">' +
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
    var btnVoz = el.querySelector('#btn-voz');
    var statusVoz = el.querySelector('#status-voz');
    var previaVoz = el.querySelector('#previa-voz');
    var transcricaoVoz = el.querySelector('#transcricao-voz');
    var nomeVoz = el.querySelector('#voz-nome');
    var qtdVoz = el.querySelector('#voz-qtd');
    var precoVoz = el.querySelector('#voz-preco');
    var alternativasVoz = el.querySelector('#alternativas-voz');
    var previaPendente = false;
    var precoSugeridoVoz = false;
    var atalhos = el.querySelector('#atalhos-produtos');
    var btnDesfazer = el.querySelector('#btn-desfazer-rapido');
    var catalogo = D.compraRapida.catalogo(storage.listarCompras());
    var ultimoRapido = null;
    var ouvindo = false;
    var sessaoVoz = 0;
    var listenerVoz = null;
    var vozNativa = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Voz;
    var reconhecimentoWeb = null;
    var precoAutomatico = '';
    var audioContexto = null;

    function prepararSom() {
      try {
        var ClasseAudio = window.AudioContext || window.webkitAudioContext;
        if (!ClasseAudio) return;
        if (!audioContexto) audioContexto = new ClasseAudio();
        if (audioContexto.state === 'suspended') audioContexto.resume().catch(function () {});
      } catch (erro) { /* som opcional */ }
    }

    function confirmarSom() {
      try {
        if (!audioContexto || audioContexto.state !== 'running') return;
        var tom = audioContexto.createOscillator();
        var volume = audioContexto.createGain();
        var agora = audioContexto.currentTime;
        tom.frequency.value = 740;
        volume.gain.setValueAtTime(0.035, agora);
        volume.gain.exponentialRampToValueAtTime(0.001, agora + 0.07);
        tom.connect(volume);
        volume.connect(audioContexto.destination);
        tom.start(agora);
        tom.stop(agora + 0.07);
        tom.onended = function () { tom.disconnect(); volume.disconnect(); };
      } catch (erro) { /* som opcional */ }
    }

    function renderizarAtalhos() {
      if (!catalogo.length) {
        atalhos.innerHTML = '<p class="texto-ajuda">Os atalhos aparecerão após suas primeiras compras.</p>';
        return;
      }
      atalhos.innerHTML = '<p class="texto-ajuda">Frequentes · usa o último preço pago</p>' +
        '<div class="atalhos-produtos">' + catalogo.slice(0, 8).map(function (p, i) {
          return '<button type="button" class="botao botao--secundario" data-atalho="' + i + '">' +
            utils.escapeHtml(p.nome) + '</button>';
        }).join('') + '</div>';
    }

    function pararVoz() {
      ouvindo = false;
      sessaoVoz++;
      btnVoz.textContent = '🎙️ Falar produtos';
      if (vozNativa) vozNativa.parar().catch(function () {});
      if (reconhecimentoWeb) {
        reconhecimentoWeb.onend = null;
        reconhecimentoWeb.abort();
        reconhecimentoWeb = null;
      }
      if (listenerVoz) {
        Promise.resolve(listenerVoz).then(function (l) { return l.remove(); }).catch(function () {});
        listenerVoz = null;
      }
    }

    function inserirRapido(dados) {
      if (!dados || idEmEdicao) {
        ui.toast('Conclua a edição do item primeiro.', 'erro');
        return;
      }
      nomeInput.value = dados.nome;
      qtdInput.value = String(dados.quantidade).replace('.', ',');
      if (dados.valorUnitario == null || !Number.isFinite(Number(dados.valorUnitario))) {
        pararVoz();
        valorInput.value = '';
        statusVoz.textContent = 'Informe o preço de ' + dados.nome + ' para adicionar.';
        atualizarAjudaProduto();
        atualizarTotalItem();
        valorInput.focus();
        return;
      }
      valorInput.value = Number(dados.valorUnitario).toFixed(2).replace('.', ',');
      adicionarItem(true);
      ultimoRapido = rascunho.itens[rascunho.itens.length - 1].id;
      rascunho.itens[rascunho.itens.length - 1].precoSugerido = Boolean(dados.sugerido);
      renderizarItens();
      btnDesfazer.hidden = false;
      statusVoz.textContent = dados.nome + ' adicionado' +
        (dados.sugerido ? ' com o último preço pago.' : '.');
      confirmarSom();
      if (navigator.vibrate) navigator.vibrate(35);
    }

    function receberFrase(texto) {
      var frases = Array.isArray(texto) ? texto : [texto];
      texto = frases[0] || '';
      var comando = utils.normalizar(texto).replace(/[.!?]+$/, '');
      if (comando === 'parar' || comando === 'parar de ouvir') {
        pararVoz();
        statusVoz.textContent = 'Escuta encerrada.';
        return;
      }
      if (comando === 'desfazer' || comando === 'desfazer ultimo') {
        desfazerRapido();
        return;
      }
      if (previaPendente) {
        if (comando === 'confirmar' || comando === 'sim' || comando === 'confirmar item') {
          confirmarPrevia();
        } else if (comando === 'descartar' || comando === 'cancelar' || comando === 'repetir') {
          descartarPrevia();
        } else {
          statusVoz.textContent = 'Confirme ou descarte a prévia antes do próximo produto.';
        }
        return;
      }
      var melhor = D.compraRapida.melhorAlternativa(frases, catalogo);
      if (!melhor) {
        statusVoz.textContent = 'Não entendi. Repita o produto e o preço.';
        return;
      }
      function preencherPrevia(frase) {
        var dados = D.compraRapida.interpretar(frase, catalogo);
        if (!dados) return;
        transcricaoVoz.textContent = 'Ouvi: “' + frase + '”';
        nomeVoz.value = dados.nome;
        qtdVoz.value = String(dados.quantidade).replace('.', ',');
        precoVoz.value = dados.valorUnitario == null ? '' : Number(dados.valorUnitario).toFixed(2).replace('.', ',');
        precoSugeridoVoz = Boolean(dados.sugerido);
        if (dados.sugerido) transcricaoVoz.textContent += ' · Preço anterior sugerido.';
      }
      preencherPrevia(melhor.texto);
      alternativasVoz.innerHTML = '';
      frases.filter(function (f, i, a) { return f && f !== melhor.texto && a.indexOf(f) === i; })
        .slice(0, 3).forEach(function (f) {
          var botao = document.createElement('button');
          botao.type = 'button';
          botao.className = 'botao botao--secundario';
          botao.textContent = f;
          botao.addEventListener('click', function () { preencherPrevia(f); });
          alternativasVoz.appendChild(botao);
        });
      previaPendente = true;
      previaVoz.hidden = false;
      statusVoz.textContent = 'Confira a prévia. Diga “confirmar” ou “descartar”.';
    }

    function descartarPrevia() {
      previaPendente = false;
      previaVoz.hidden = true;
      statusVoz.textContent = ouvindo ? 'Ouvindo… fale o próximo produto.' : 'Prévia descartada.';
    }

    function confirmarPrevia() {
      if (!previaPendente) return;
      if (idEmEdicao) {
        statusVoz.textContent = 'Conclua a edição do item antes de confirmar.';
        return;
      }
      var nome = nomeVoz.value.trim();
      var qtd = utils.parseNumero(qtdVoz.value);
      var preco = utils.parseNumero(precoVoz.value);
      if (!nome || !Number.isFinite(qtd) || qtd <= 0 || !Number.isFinite(preco) || preco < 0) {
        statusVoz.textContent = 'Complete nome, quantidade e preço antes de confirmar.';
        return;
      }
      previaPendente = false;
      previaVoz.hidden = true;
      inserirRapido({ nome: nome, quantidade: qtd, valorUnitario: preco, sugerido: precoSugeridoVoz });
    }

    function desfazerRapido() {
      if (ultimoRapido) excluirItem(ultimoRapido);
      ultimoRapido = null;
      btnDesfazer.hidden = true;
    }

    async function iniciarVoz() {
      if (ouvindo) {
        pararVoz();
        statusVoz.textContent = 'Escuta encerrada.';
        return;
      }
      if (idEmEdicao) {
        ui.toast('Conclua a edição do item primeiro.', 'erro');
        return;
      }
      var sessao = ++sessaoVoz;
      ouvindo = true;
      btnVoz.textContent = '■ Parar de ouvir';
      statusVoz.textContent = 'Preparando microfone…';
      try {
        if (vozNativa) {
          var registro = await vozNativa.addListener('voz', function (evento) {
            if (!ouvindo || sessao !== sessaoVoz) return;
            if (evento.tipo === 'ouvindo') statusVoz.textContent = 'Ouvindo… fale um produto por vez.';
            if (evento.tipo === 'parcial' && evento.texto) statusVoz.textContent = evento.texto;
            if (evento.tipo === 'resultado' && evento.texto) receberFrase(
              evento.alternativas && evento.alternativas.length ? evento.alternativas : [evento.texto]
            );
            if (evento.tipo === 'erro' || evento.tipo === 'parou') {
              pararVoz();
              statusVoz.textContent = evento.texto || 'Escuta encerrada.';
            }
          });
          if (!ouvindo || sessao !== sessaoVoz) { await registro.remove(); return; }
          listenerVoz = registro;
          await vozNativa.iniciar({ produtos: produtos().map(function (p) { return p.nome; }).slice(0, 100) });
          if (!ouvindo || sessao !== sessaoVoz) await vozNativa.parar();
        } else {
          var ClasseVoz = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!ClasseVoz) throw new Error('Reconhecimento de voz indisponível neste navegador.');
          var web = new ClasseVoz();
          reconhecimentoWeb = web;
          web.lang = 'pt-BR';
          web.continuous = true;
          web.maxAlternatives = 5;
          web.interimResults = false;
          web.onstart = function () { statusVoz.textContent = 'Ouvindo… fale um produto por vez.'; };
          web.onresult = function (evento) {
            for (var i = evento.resultIndex; i < evento.results.length && ouvindo; i++) {
              if (evento.results[i].isFinal) {
                var alternativas = [];
                for (var j = 0; j < evento.results[i].length; j++) alternativas.push(evento.results[i][j].transcript);
                receberFrase(alternativas);
              }
            }
          };
          web.onerror = function (evento) {
            if (evento.error !== 'no-speech') {
              pararVoz();
              statusVoz.textContent = 'Não foi possível usar o microfone.';
            }
          };
          web.onend = function () {
            if (ouvindo && reconhecimentoWeb === web) {
              try { web.start(); } catch (erro) { pararVoz(); }
            }
          };
          web.start();
        }
      } catch (erro) {
        if (sessao !== sessaoVoz) return;
        pararVoz();
        statusVoz.textContent = erro.message || 'Não foi possível iniciar a voz.';
        ui.toast(statusVoz.textContent, 'erro');
      }
    }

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
              utils.formatarMoeda(item.valorUnitario) +
              (item.precoSugerido ? ' · preço anterior' : '') + '</span>' +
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
      precoAutomatico = '';
      nomeInput.value = '';
      qtdInput.value = '1';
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
      if (ouvindo) {
        pararVoz();
        statusVoz.textContent = 'Escuta encerrada para editar o item.';
      }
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

    function adicionarItem(rapido) {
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
      if (rapido !== true) nomeInput.focus();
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
      if (precoAutomatico && valorInput.value === precoAutomatico) valorInput.value = '';
      precoAutomatico = '';
      if (!idEmEdicao && !valorInput.value) {
        var sugestaoPreco = catalogo.filter(function (p) {
          return p.chave === utils.normalizar(nomeInput.value);
        })[0];
        if (sugestaoPreco) {
          valorInput.value = Number(sugestaoPreco.preco).toFixed(2).replace('.', ',');
          precoAutomatico = valorInput.value;
          atualizarTotalItem();
        }
      }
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
      var referencia = catalogo.filter(function (p) { return p.chave === produto.chave; })[0];
      if (referencia && !valorInput.value) {
        valorInput.value = Number(referencia.preco).toFixed(2).replace('.', ',');
        precoAutomatico = valorInput.value;
        atualizarTotalItem();
      }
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

    btnSalvarItem.addEventListener('click', function () { adicionarItem(false); });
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

    btnVoz.addEventListener('click', function () { prepararSom(); iniciarVoz(); });
    el.querySelector('#voz-confirmar').addEventListener('click', confirmarPrevia);
    el.querySelector('#voz-descartar').addEventListener('click', descartarPrevia);
    [nomeVoz, qtdVoz, precoVoz].forEach(function (campo) {
      campo.addEventListener('focus', function () {
        if (ouvindo) {
          pararVoz();
          statusVoz.textContent = 'Escuta pausada para editar a prévia.';
        }
      });
    });
    precoVoz.addEventListener('input', function () { precoSugeridoVoz = false; });
    atalhos.addEventListener('click', function (evento) {
      var botao = evento.target.closest('[data-atalho]');
      if (!botao) return;
      prepararSom();
      var produto = catalogo[Number(botao.getAttribute('data-atalho'))];
      if (produto) inserirRapido({ nome: produto.nome, quantidade: 1, valorUnitario: produto.preco, sugerido: true });
    });
    btnDesfazer.addEventListener('click', desfazerRapido);
    window.addEventListener('hashchange', function () {
      pararVoz();
      if (audioContexto) audioContexto.close().catch(function () {});
    }, { once: true });
    renderizarAtalhos();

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
