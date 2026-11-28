/*
 * despensaPlus - captura e processamento de fotos via OCR
 *
 * A mesma base atende a nota fiscal e a etiqueta de gôndola:
 * - nota fiscal: lado maior de até 2200px;
 * - etiqueta: lado maior de até 1600px;
 * - a imagem é comprimida em JPEG e enviada ao Cloudflare Worker.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.ocr = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LADO_MAXIMO_NOTA = 2200;
  var LADO_MAXIMO_ETIQUETA = 1600;
  var LADO_MAXIMO = LADO_MAXIMO_NOTA;
  var QUALIDADE_JPEG = 0.82;
  var TIMEOUT_LEITURA_MS = 45000;
  var TIMEOUT_CONEXAO_MS = 15000;

  function criarErro(mensagem, codigo) {
    var erro = new Error(mensagem);
    if (codigo) erro.codigo = codigo;
    return erro;
  }

  function comManual(mensagem) {
    var texto = String(mensagem == null ? '' : mensagem).trim();
    if (!texto) texto = 'Não foi possível concluir a leitura.';
    if (!/cadastro manual/i.test(texto)) {
      texto += ' Você pode continuar com o cadastro manual.';
    }
    return texto;
  }

  function obterModuloConfig() {
    var despensa = null;
    if (typeof window !== 'undefined' && window.Despensa) {
      despensa = window.Despensa;
    } else if (typeof globalThis !== 'undefined' && globalThis.Despensa) {
      despensa = globalThis.Despensa;
    }
    return despensa && despensa.ocrConfig ? despensa.ocrConfig : null;
  }

  function configuracaoAtual() {
    var config = obterModuloConfig();
    if (!config) return { workerUrl: '', appToken: '' };

    if (typeof config.carregar === 'function') {
      var carregada = config.carregar() || {};
      return {
        workerUrl: String(carregada.workerUrl || ''),
        appToken: String(carregada.appToken || '')
      };
    }

    return {
      workerUrl: String(config.workerUrl || ''),
      appToken: String(config.appToken || '')
    };
  }

  function normalizarBase(url) {
    var config = obterModuloConfig();
    if (config && typeof config.normalizarUrl === 'function') {
      return config.normalizarUrl(url);
    }
    return String(url == null ? '' : url)
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api\/ocr-(?:nota|etiqueta)$/i, '')
      .replace(/\/health$/i, '')
      .replace(/\/+$/, '');
  }

  function construirUrlComBase(base, endpoint) {
    var config = obterModuloConfig();
    if (config && typeof config.construirUrlComBase === 'function') {
      return config.construirUrlComBase(base, endpoint);
    }

    var caminho = String(endpoint == null ? '' : endpoint).trim();
    var raiz = normalizarBase(base);
    if (!raiz) return '';
    if (!caminho) return raiz;
    if (/^https?:\/\//i.test(caminho)) return caminho;
    if (caminho.charAt(0) !== '/') caminho = '/' + caminho;
    return raiz + caminho;
  }

  function estaOnline() {
    var config = obterModuloConfig();
    if (config && typeof config.isOnline === 'function') return config.isOnline();
    try {
      if (typeof navigator !== 'undefined' && 'onLine' in navigator) return Boolean(navigator.onLine);
    } catch (erro) {
      // Sem navigator (Node/CI): assume online.
    }
    return true;
  }

  /**
   * Redimensiona uma imagem mantendo a proporção com o lado maior limitado
   * ao valor informado (2200px para nota, 1600px para etiqueta).
   */
  function redimensionarImagem(imagemOuCanvas, ladoMaximo) {
    return new Promise(function (resolver, rejeitar) {
      try {
        var limite = Number(ladoMaximo) > 0 ? Number(ladoMaximo) : LADO_MAXIMO_NOTA;
        var largura = imagemOuCanvas.naturalWidth || imagemOuCanvas.width;
        var altura = imagemOuCanvas.naturalHeight || imagemOuCanvas.height;

        if (!largura || !altura) {
          rejeitar(new Error('Dimensões da imagem inválidas.'));
          return;
        }

        var proporcao = 1;
        if (largura > limite || altura > limite) {
          proporcao = largura > altura ? (limite / largura) : (limite / altura);
        }

        var novaLargura = Math.max(1, Math.round(largura * proporcao));
        var novaAltura = Math.max(1, Math.round(altura * proporcao));

        var canvas = document.createElement('canvas');
        canvas.width = novaLargura;
        canvas.height = novaAltura;

        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, novaLargura, novaAltura);
        ctx.drawImage(imagemOuCanvas, 0, 0, novaLargura, novaAltura);

        var dataUrl = canvas.toDataURL('image/jpeg', QUALIDADE_JPEG);
        var base64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
        resolver({ base64: base64, dataUrl: dataUrl, largura: novaLargura, altura: novaAltura });
      } catch (err) {
        rejeitar(err);
      }
    });
  }

  /**
   * Converte um arquivo File/Blob em objeto Image carregado.
   */
  function carregarArquivoComoImagem(arquivo) {
    return new Promise(function (resolver, rejeitar) {
      if (!arquivo || !arquivo.type || !arquivo.type.startsWith('image/')) {
        rejeitar(new Error('O arquivo selecionado não é uma imagem válida.'));
        return;
      }

      var leitor = new FileReader();
      leitor.onload = function () {
        var img = new Image();
        img.onload = function () { resolver(img); };
        img.onerror = function () { rejeitar(new Error('Não foi possível decodificar a imagem selecionada.')); };
        img.src = leitor.result;
      };
      leitor.onerror = function () { rejeitar(new Error('Falha ao ler o arquivo selecionado.')); };
      leitor.readAsDataURL(arquivo);
    });
  }

  function carregarDataUrlComoImagem(dataUrl) {
    return new Promise(function (resolver, rejeitar) {
      var img = new Image();
      img.onload = function () { resolver(img); };
      img.onerror = function () {
        rejeitar(new Error('Não foi possível processar a imagem capturada.'));
      };
      img.src = dataUrl;
    });
  }

  async function prepararBase64(base64, mimeType, ladoMaximo) {
    var dataUrl = 'data:' + (mimeType || 'image/jpeg') + ';base64,' + base64;
    var img = await carregarDataUrlComoImagem(dataUrl);
    var redimensionada = await redimensionarImagem(img, ladoMaximo);
    return {
      base64: redimensionada.base64,
      mimeType: 'image/jpeg'
    };
  }

  function ehCancelamento(erro) {
    var mensagem = String(erro && (erro.message || erro));
    return mensagem.indexOf('User cancelled') >= 0 ||
      mensagem.indexOf('cancelled') >= 0 ||
      mensagem.indexOf('canceled') >= 0;
  }

  function erroCancelado(mensagem) {
    var erro = new Error(mensagem || 'Captura cancelada pelo usuário.');
    erro.cancelado = true;
    return erro;
  }

  async function garantirPermissaoCamera(Camera, avisar) {
    if (!Camera || typeof Camera.checkPermissions !== 'function') return true;

    var estado = await Camera.checkPermissions();
    if (estado && estado.camera === 'granted') return true;

    if (typeof Camera.requestPermissions === 'function') {
      var pedido = await Camera.requestPermissions({ permissions: ['camera', 'photos'] });
      if (pedido && pedido.camera === 'granted') return true;
    }

    if (typeof avisar === 'function') {
      avisar('Permissão de câmera não concedida. Você pode escolher uma foto da galeria ou usar o cadastro manual.');
    }
    return false;
  }

  /**
   * Captura uma foto usando o plugin @capacitor/camera (se disponível) ou o
   * seletor de arquivo do navegador/WebView como alternativa.
   *
   * Opções:
   * - ladoMaximo: 2200 para nota (padrão) ou 1600 para etiqueta;
   * - aoAvisar: função para exibir avisos discretos (plugin ausente etc.).
   */
  async function capturarFoto(opcoes) {
    var config = opcoes || {};
    var ladoMaximo = Number(config.ladoMaximo) > 0 ? Number(config.ladoMaximo) : LADO_MAXIMO_NOTA;
    var avisar = typeof config.aoAvisar === 'function' ? config.aoAvisar : null;

    var cap = typeof window !== 'undefined' ? window.Capacitor : null;
    var plugins = cap && cap.Plugins ? cap.Plugins : {};
    var Camera = plugins.Camera || (typeof window !== 'undefined' && window.Despensa ? window.Despensa.Camera : null);
    var nativo = Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());

    if (Camera && typeof Camera.getPhoto === 'function') {
      var podeUsarCamera = true;
      try {
        podeUsarCamera = await garantirPermissaoCamera(Camera, avisar);
      } catch (erroPermissao) {
        podeUsarCamera = false;
        if (avisar) {
          avisar('Não foi possível verificar a permissão da câmera. Usando o seletor de arquivos do aparelho.');
        }
      }

      if (podeUsarCamera) {
        try {
          var foto = await Camera.getPhoto({
            quality: 88,
            allowEditing: false,
            resultType: 'base64',
            source: 'PROMPT',
            width: ladoMaximo,
            correctOrientation: true
          });

          var base64Foto = foto && foto.base64String
            ? String(foto.base64String)
            : (foto && foto.dataUrl
              ? String(foto.dataUrl).replace(/^data:[^;]+;base64,/, '')
              : '');

          if (base64Foto) {
            try {
              return await prepararBase64(base64Foto, 'image/jpeg', ladoMaximo);
            } catch (erroRedimensionar) {
              console.warn('despensaPlus: não foi possível redimensionar a foto nativa.', erroRedimensionar);
              return { base64: base64Foto, mimeType: 'image/jpeg' };
            }
          }
        } catch (erro) {
          if (ehCancelamento(erro)) throw erroCancelado();

          if (erro && (erro.permissao || /permission|permiss/i.test(String(erro.message || erro)))) {
            if (avisar) {
              avisar('Permissão de câmera não concedida. Usando o seletor de arquivos do aparelho.');
            }
          } else {
            console.warn('despensaPlus: falha na câmera nativa, tentando seletor de arquivo.', erro);
          }
        }
      }
    } else if (nativo && avisar) {
      avisar('O plugin nativo de câmera não está disponível neste APK. Usando o seletor de arquivos do aparelho.');
    }

    // Alternativa: seletor de arquivo HTML5 com captura de câmera no celular.
    return new Promise(function (resolver, rejeitar) {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.capture = 'environment';
      input.style.position = 'fixed';
      input.style.top = '-9999px';
      input.style.opacity = '0';
      document.body.appendChild(input);

      input.onchange = async function () {
        var arquivo = input.files && input.files[0];
        if (input.parentNode) document.body.removeChild(input);
        if (!arquivo) {
          rejeitar(erroCancelado('Nenhuma foto selecionada.'));
          return;
        }

        try {
          var img = await carregarArquivoComoImagem(arquivo);
          var redim = await redimensionarImagem(img, ladoMaximo);
          resolver({
            base64: redim.base64,
            mimeType: 'image/jpeg'
          });
        } catch (err) {
          rejeitar(err);
        }
      };

      input.onerror = function () {
        if (input.parentNode) document.body.removeChild(input);
        rejeitar(new Error('Falha ao abrir a câmera ou galeria.'));
      };

      input.click();
    });
  }

  function codigoDeErro(dados) {
    var codigo = dados && dados.codigo ? String(dados.codigo) : '';
    if (codigo === 'TIMEOUT') return 'TIMEOUT';
    if (codigo === 'JSON_INVALIDO' || codigo === 'CORPO_INVALIDO') return 'JSON';
    if (codigo === 'NVIDIA_LIMITE') return 'NVIDIA';
    if (codigo === 'TOKEN_INVALIDO') return 'TOKEN';
    if (codigo === 'APP_TOKEN_AUSENTE') return 'TOKEN';
    if (codigo === 'NVIDIA_API_KEY_AUSENTE') return 'NVIDIA';
    if (codigo === 'NVIDIA_CHAVE_INVALIDA') return 'NVIDIA';
    return 'NVIDIA';
  }

  /**
   * Envia a imagem para o Cloudflare Worker.
   *
   * Opções:
   * - tipo: 'nota' (padrão) ou 'etiqueta';
   * - endpoint: caminho opcional, por exemplo '/api/ocr-etiqueta'.
   */
  async function enviarParaOcr(imagemBase64, mimeType, opcoes) {
    var config = opcoes || {};
    var tipo = config.tipo === 'etiqueta' ? 'etiqueta' : 'nota';
    var endpoint = config.endpoint || (tipo === 'etiqueta' ? '/api/ocr-etiqueta' : '/api/ocr-nota');
    var dadosConfig = configuracaoAtual();

    if (!dadosConfig.workerUrl) {
      throw criarErro(
        comManual('A leitura por foto ainda não está configurada. Abra Configurações e informe a URL e o token do Worker.'),
        'SEM_CONFIG'
      );
    }

    if (!dadosConfig.appToken) {
      throw criarErro(
        comManual('O token do Worker não está configurado. Abra Configurações e informe o token definido em APP_TOKEN.'),
        'SEM_CONFIG'
      );
    }

    if (!estaOnline()) {
      throw criarErro(
        comManual('Você está sem conexão com a internet. Verifique sua rede.'),
        'SEM_INTERNET'
      );
    }

    var alvo = construirUrlComBase(dadosConfig.workerUrl, endpoint);
    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, TIMEOUT_LEITURA_MS);

    try {
      var resposta;
      try {
        resposta = await fetch(alvo, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-App-Token': dadosConfig.appToken
          },
          body: JSON.stringify({
            imagemBase64: imagemBase64,
            mimeType: mimeType || 'image/jpeg'
          }),
          signal: controller.signal
        });
      } catch (erroRede) {
        if (erroRede && erroRede.name === 'AbortError') throw erroRede;
        throw criarErro(
          comManual('Não foi possível acessar o serviço de leitura. Verifique sua internet e a URL do Worker em Configurações.'),
          'REDE'
        );
      }

      clearTimeout(timeoutId);

      if (resposta.status === 401 || resposta.status === 403) {
        throw criarErro(
          comManual('Token do Worker inválido ou ausente. Atualize o token em Configurações.'),
          'TOKEN'
        );
      }

      if (resposta.status === 404) {
        throw criarErro(
          comManual('Endereço do Worker não encontrado. Confira a URL em Configurações.'),
          'URL'
        );
      }

      if (resposta.status === 429) {
        throw criarErro(
          comManual('Limite de uso da NVIDIA atingido no momento. Tente novamente mais tarde.'),
          'NVIDIA'
        );
      }

      var contentType = resposta.headers.get('content-type') || '';
      var dados = null;

      if (contentType.indexOf('application/json') >= 0) {
        try {
          dados = await resposta.json();
        } catch (erroJson) {
          throw criarErro(
            comManual('O serviço de leitura retornou uma resposta inválida. Tente novamente.'),
            'JSON'
          );
        }
      } else {
        var texto = await resposta.text();
        throw criarErro(
          comManual('O serviço de leitura retornou uma resposta inesperada: ' + texto.slice(0, 150)),
          'JSON'
        );
      }

      if (!resposta.ok) {
        var mensagem = dados && dados.erro
          ? dados.erro
          : ('O serviço de leitura respondeu com erro ' + resposta.status + '.');
        throw criarErro(comManual(mensagem), codigoDeErro(dados));
      }

      if (!dados || typeof dados !== 'object') {
        throw criarErro(
          comManual('A leitura não retornou dados estruturados. Tente novamente.'),
          'JSON'
        );
      }

      return dados;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err && err.name === 'AbortError') {
        throw criarErro(
          comManual('O tempo de resposta da leitura esgotou. Tente novamente.'),
          'TIMEOUT'
        );
      }
      throw err;
    }
  }

  /**
   * Testa GET <workerUrl>/health com o token informado.
   * Usado pelo botão "Testar conexão" em Configurações.
   */
  async function testarConexao(workerUrl, appToken) {
    var base = normalizarBase(workerUrl);
    if (!base) throw criarErro('Informe a URL do Worker.', 'SEM_CONFIG');
    if (!String(appToken || '').trim()) throw criarErro('Informe o token do Worker.', 'SEM_CONFIG');

    var alvo = construirUrlComBase(base, '/health');
    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, TIMEOUT_CONEXAO_MS);

    try {
      var resposta;
      try {
        resposta = await fetch(alvo, {
          method: 'GET',
          headers: { 'X-App-Token': String(appToken).trim() },
          signal: controller.signal
        });
      } catch (erroRede) {
        if (erroRede && erroRede.name === 'AbortError') throw erroRede;
        throw criarErro('Não foi possível acessar o Worker. Verifique a URL e sua conexão.', 'REDE');
      }

      clearTimeout(timeoutId);

      if (resposta.status === 401 || resposta.status === 403) {
        throw criarErro('Token inválido. Confira o valor de APP_TOKEN no Worker.', 'TOKEN');
      }
      if (resposta.status === 404) {
        throw criarErro('URL não encontrada. Confira se o Worker foi publicado e se a URL está correta.', 'URL');
      }

      var contentType = resposta.headers.get('content-type') || '';
      var dados = null;
      if (contentType.indexOf('application/json') >= 0) {
        try {
          dados = await resposta.json();
        } catch (erroJson) {
          throw criarErro('O Worker respondeu com um JSON inválido.', 'JSON');
        }
      }

      if (!resposta.ok) {
        var mensagem = dados && dados.erro
          ? dados.erro
          : ('O Worker respondeu com erro ' + resposta.status + '.');
        throw criarErro(mensagem, codigoDeErro(dados));
      }
      if (!dados || dados.ok !== true) {
        throw criarErro('O Worker respondeu, mas não confirmou o serviço. Verifique a URL.', 'JSON');
      }

      return dados;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err && err.name === 'AbortError') {
        throw criarErro('A conexão demorou demais. Verifique sua internet e a URL do Worker.', 'TIMEOUT');
      }
      throw err;
    }
  }

  return {
    LADO_MAXIMO: LADO_MAXIMO,
    LADO_MAXIMO_NOTA: LADO_MAXIMO_NOTA,
    LADO_MAXIMO_ETIQUETA: LADO_MAXIMO_ETIQUETA,
    QUALIDADE_JPEG: QUALIDADE_JPEG,
    redimensionarImagem: redimensionarImagem,
    carregarArquivoComoImagem: carregarArquivoComoImagem,
    capturarFoto: capturarFoto,
    enviarParaOcr: enviarParaOcr,
    testarConexao: testarConexao
  };
});
