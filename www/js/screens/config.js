/*
 * despensaPlus - tela Configurações (backup e dados)
 */
(function (D) {
  'use strict';

  var utils = D.utils;
  var storage = D.storage;
  var ui = D.ui;

  function render(el, ctx) {
    var estatisticas = storage.estatisticas();
    var ocrConfig = D.ocrConfig;
    var configOcr = ocrConfig && typeof ocrConfig.carregar === 'function'
      ? ocrConfig.carregar()
      : { workerUrl: '', appToken: '' };

    var html = '<section class="tela tela--config">';
    html += ui.cabecalho('Configurações', 'Ajustes e backup');

    html += '<div class="cartao cartao--info">' +
      '<div class="info-linha">' +
        '<span>Compras registradas</span>' +
        '<strong>' + estatisticas.compras + '</strong>' +
      '</div>' +
      '<div class="info-linha">' +
        '<span>Produtos cadastrados</span>' +
        '<strong>' + estatisticas.produtos + '</strong>' +
      '</div>' +
      '<div class="info-linha">' +
        '<span>Meses com dados</span>' +
        '<strong>' + estatisticas.meses + '</strong>' +
      '</div>' +
      '<div class="info-linha">' +
        '<span>Sobras ativas</span>' +
        '<strong>' + estatisticas.sobrasAtivas + '</strong>' +
      '</div>' +
    '</div>';

    html += '<div class="secao">' +
      '<h2 class="secao__titulo">Leitura por foto (OCR)</h2>' +
      '<div class="cartao">' +
        '<p class="texto-ajuda">Informe a URL e o token do seu Cloudflare Worker para usar a leitura de nota fiscal e de etiqueta. ' +
          'Esses dados ficam salvos somente neste aparelho e não entram no backup.</p>' +
        '<div class="campo">' +
          '<label for="ocr-url">URL do Worker</label>' +
          '<input id="ocr-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" ' +
            'placeholder="https://seu-worker.workers.dev" value="' + utils.escapeHtml(configOcr.workerUrl) + '">' +
          '<span class="campo__ajuda">Use a URL base, sem /api/ocr-nota.</span>' +
        '</div>' +
        '<div class="campo">' +
          '<label for="ocr-token">Token do Worker</label>' +
          '<input id="ocr-token" type="password" autocomplete="off" autocapitalize="off" ' +
            'placeholder="Token definido em APP_TOKEN" value="' + utils.escapeHtml(configOcr.appToken) + '">' +
          '<span class="campo__ajuda">O mesmo valor configurado no secret APP_TOKEN do Worker.</span>' +
        '</div>' +
        '<div class="acoes-ocr">' +
          '<button type="button" class="botao botao--secundario" id="btn-testar-ocr">Testar conexão</button>' +
          '<button type="button" class="botao botao--primario" id="btn-salvar-ocr">Salvar configuração</button>' +
        '</div>' +
        '<span class="campo__ajuda" id="ocr-status" role="status"></span>' +
      '</div>' +
    '</div>';

    html += '<div class="secao">' +
      '<h2 class="secao__titulo">Backup dos dados</h2>' +
      '<div class="cartao">' +
        '<p class="texto-ajuda">Seus dados ficam somente neste aparelho, sem servidor. ' +
          'Exporte um arquivo JSON para guardar uma cópia ou transferir para outro celular.</p>' +
        '<button type="button" class="botao botao--primario botao--bloco" id="btn-exportar">' +
          ui.icone('baixar') + ' Exportar backup (.json)' +
        '</button>' +
        '<button type="button" class="botao botao--secundario botao--bloco" id="btn-importar">' +
          ui.icone('subir') + ' Importar backup' +
        '</button>' +
        '<button type="button" class="botao botao--texto botao--bloco" id="btn-copiar">' +
          ui.icone('copiar') + ' Copiar dados JSON' +
        '</button>' +
        '<input type="file" id="arquivo-import" accept=".json,application/json" hidden>' +
      '</div>' +
    '</div>';

    html += '<div class="secao">' +
      '<h2 class="secao__titulo">Sobre</h2>' +
      '<div class="cartao sobre">' +
        '<div class="sobre__marca">' +
          '<img src="img/icon-64.png" alt="" width="44" height="44" class="topo__logo">' +
          '<div>' +
            '<strong>despensaPlus</strong>' +
            '<span>Versão 1.2.1</span>' +
          '</div>' +
        '</div>' +
        '<p class="texto-ajuda">Controle de compras de supermercado e despensa. ' +
          'O cadastro manual funciona 100% offline. Quando você configura a leitura por foto, ' +
          'apenas a imagem é enviada ao seu Cloudflare Worker.</p>' +
        '<p class="texto-ajuda">Feito com HTML, CSS e JavaScript, empacotado com Capacitor.</p>' +
      '</div>' +
    '</div>';

    html += '<div class="secao">' +
      '<h2 class="secao__titulo">Zona de perigo</h2>' +
      '<div class="cartao cartao--perigo">' +
        '<p class="texto-ajuda">Apaga todas as compras, itens e produtos deste aparelho. ' +
          'Faça um backup antes de continuar.</p>' +
        '<button type="button" class="botao botao--perigo botao--bloco" id="btn-apagar">' +
          ui.icone('lixeira') + ' Apagar todos os dados' +
        '</button>' +
      '</div>' +
    '</div>';

    html += '</section>';
    el.innerHTML = html;

    var inputArquivo = el.querySelector('#arquivo-import');

    el.querySelector('#btn-exportar').addEventListener('click', function () {
      exportar();
    });

    el.querySelector('#btn-importar').addEventListener('click', function () {
      inputArquivo.click();
    });

    inputArquivo.addEventListener('change', function () {
      var arquivo = inputArquivo.files && inputArquivo.files[0];
      if (!arquivo) return;

      var leitor = new FileReader();
      leitor.onload = function () {
        importarTexto(String(leitor.result || ''), ctx);
        inputArquivo.value = '';
      };
      leitor.onerror = function () {
        ui.toast('Não foi possível ler o arquivo.', 'erro');
        inputArquivo.value = '';
      };
      leitor.readAsText(arquivo);
    });

    el.querySelector('#btn-copiar').addEventListener('click', function () {
      copiarJson();
    });

    var ocrUrlInput = el.querySelector('#ocr-url');
    var ocrTokenInput = el.querySelector('#ocr-token');
    var ocrStatus = el.querySelector('#ocr-status');
    var btnTestarOcr = el.querySelector('#btn-testar-ocr');
    var btnSalvarOcr = el.querySelector('#btn-salvar-ocr');

    function normalizarUrlOcr() {
      if (ocrConfig && typeof ocrConfig.normalizarUrl === 'function') {
        return ocrConfig.normalizarUrl(ocrUrlInput.value);
      }
      return ocrUrlInput.value.trim().replace(/\/+$/, '');
    }

    function urlOcrValida(url) {
      if (ocrConfig && typeof ocrConfig.urlValida === 'function') return ocrConfig.urlValida(url);
      try {
        var parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch (erro) {
        return false;
      }
    }

    btnSalvarOcr.addEventListener('click', function () {
      var url = normalizarUrlOcr();
      var token = ocrTokenInput.value.trim();

      if (!url && !token) {
        if (ocrConfig && typeof ocrConfig.limpar === 'function') ocrConfig.limpar();
        ocrStatus.textContent = 'Leitura por foto desativada.';
        ui.toast('Leitura por foto desativada.');
        return;
      }

      if (!url) {
        ui.toast('Informe a URL do Worker.', 'erro');
        ocrUrlInput.focus();
        return;
      }

      if (!urlOcrValida(url)) {
        ui.toast('A URL do Worker não é válida. Use algo como https://seu-worker.workers.dev.', 'erro');
        ocrUrlInput.focus();
        return;
      }

      if (!token) {
        ui.toast('Informe o token do Worker.', 'erro');
        ocrTokenInput.focus();
        return;
      }

      try {
        var salvo = ocrConfig.salvar({ workerUrl: url, appToken: token });
        ocrUrlInput.value = salvo.workerUrl;
        ocrStatus.textContent = 'Configuração salva neste aparelho.';
        ui.toast('Configuração de leitura salva.');
      } catch (erro) {
        ui.toast(erro.message || 'Não foi possível salvar a configuração.', 'erro');
      }
    });

    btnTestarOcr.addEventListener('click', async function () {
      var url = normalizarUrlOcr();
      var token = ocrTokenInput.value.trim();

      if (!url) {
        ui.toast('Informe a URL do Worker.', 'erro');
        ocrUrlInput.focus();
        return;
      }

      if (!urlOcrValida(url)) {
        ui.toast('A URL do Worker não é válida. Use algo como https://seu-worker.workers.dev.', 'erro');
        ocrUrlInput.focus();
        return;
      }

      if (!token) {
        ui.toast('Informe o token do Worker.', 'erro');
        ocrTokenInput.focus();
        return;
      }

      btnTestarOcr.disabled = true;
      ocrStatus.textContent = 'Testando conexão...';

      try {
        var dados = await D.ocr.testarConexao(url, token);
        if (dados && dados.nvidia_configurada === false) {
          ocrStatus.textContent = 'Worker acessível, mas a NVIDIA_API_KEY não está configurada no Worker.';
          ui.toast('Worker acessível, mas falta configurar a NVIDIA_API_KEY.', 'erro');
        } else {
          ocrStatus.textContent = 'Conexão funcionando' +
            (dados && dados.versao ? ' (versão ' + dados.versao + ')' : '') + '.';
          ui.toast('Conexão com o Worker funcionando.');
        }
      } catch (erro) {
        ocrStatus.textContent = erro && erro.message ? erro.message : 'Não foi possível conectar.';
        ui.toast(ocrStatus.textContent, 'erro');
      } finally {
        btnTestarOcr.disabled = false;
      }
    });

    el.querySelector('#btn-apagar').addEventListener('click', async function () {
      var confirmou = await ui.confirmar({
        titulo: 'Apagar todos os dados?',
        mensagem: 'Todas as compras, itens e produtos serão removidos deste aparelho. ' +
          'Esta ação não pode ser desfeita.',
        textoConfirmar: 'Apagar tudo',
        perigoso: true
      });
      if (!confirmou) return;

      try {
        storage.apagarTudo();
        ui.toast('Todos os dados foram apagados.');
        ctx.navegar('#/inicio');
      } catch (erro) {
        ui.toast(erro.message, 'erro');
      }
    });
  }

  function exportarNativo(json, nome) {
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) {
      return null;
    }

    var plugins = cap.Plugins || {};
    if (!plugins.Filesystem || !plugins.Share) return null;

    return (async function () {
      var resultado = await plugins.Filesystem.writeFile({
        path: nome,
        data: json,
        directory: 'CACHE',
        encoding: 'utf8',
        recursive: true
      });

      await plugins.Share.share({
        title: 'Backup despensaPlus',
        text: 'Backup dos dados do despensaPlus',
        files: [resultado.uri],
        dialogTitle: 'Salvar ou compartilhar backup'
      });
    })();
  }

  async function exportar() {
    var json = storage.exportar();
    var nome = 'despensaPlus-backup-' + utils.hojeISO() + '.json';
    var tentativaNativa = exportarNativo(json, nome);

    if (tentativaNativa) {
      try {
        await tentativaNativa;
        ui.toast('Backup pronto para salvar ou compartilhar.');
        return;
      } catch (erro) {
        console.warn('despensaPlus: exportação nativa indisponível, usando download.', erro);
      }
    }

    try {
      ui.baixarArquivo(nome, json);
      ui.toast('Backup baixado. Confira a pasta de downloads.');
    } catch (erro) {
      ui.toast('Não foi possível baixar o arquivo. Use "Copiar dados JSON".', 'erro');
    }
  }

  async function importarTexto(texto, ctx) {
    var dados;
    try {
      dados = JSON.parse(texto);
    } catch (erro) {
      ui.toast('O arquivo não é um JSON válido.', 'erro');
      return;
    }

    var quantidade = dados && Array.isArray(dados.compras) ? dados.compras.length : 0;
    var confirmou = await ui.confirmar({
      titulo: 'Importar backup?',
      mensagem: 'O arquivo contém ' + quantidade + ' ' +
        utils.plural(quantidade, 'compra', 'compras') +
        '. Todos os dados atuais serão substituídos. Deseja continuar?',
      textoConfirmar: 'Importar',
      perigoso: true
    });
    if (!confirmou) return;

    try {
      var resultado = storage.importar(texto);
      var mensagem = 'Backup importado: ' + resultado.compras + ' ' +
        utils.plural(resultado.compras, 'compra', 'compras');
      if (resultado.sobras) {
        mensagem += ' e ' + resultado.sobras + ' ' +
          utils.plural(resultado.sobras, 'sobra', 'sobras');
      }
      ui.toast(mensagem + '.');
      ctx.recarregar();
    } catch (erro) {
      ui.toast(erro.message || 'Não foi possível importar o backup.', 'erro');
    }
  }

  async function copiarJson() {
    var json = storage.exportar();
    var copiou = await ui.copiarTexto(json);

    if (copiou) {
      ui.toast('JSON copiado para a área de transferência.');
      return;
    }

    var modal = ui.abrirModal('Copiar dados JSON',
      '<p class="texto-ajuda">Selecione todo o conteúdo abaixo e copie manualmente.</p>' +
      '<textarea class="area-json" readonly>' + utils.escapeHtml(json) + '</textarea>' +
      '<button type="button" class="botao botao--secundario botao--bloco" data-selecionar>Selecionar tudo</button>'
    );

    var area = modal.corpo.querySelector('textarea');
    modal.corpo.querySelector('[data-selecionar]').addEventListener('click', function () {
      area.focus();
      area.select();
      try {
        document.execCommand('copy');
        ui.toast('JSON copiado.');
      } catch (erro) {
        // O usuário ainda pode copiar manualmente.
      }
    });
  }

  D.telas = D.telas || {};
  D.telas.config = { render: render };
})(window.Despensa);
