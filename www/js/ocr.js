/*
 * despensaPlus - captura e processamento de cupom fiscal via OCR
 * Reduz a imagem no cliente (~1600px, JPEG ~0.8) e comunica-se com o Cloudflare Worker.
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

  var LADO_MAXIMO = 1600;
  var QUALIDADE_JPEG = 0.82;

  /**
   * Redimensiona uma imagem mantendo a proporção com lado máximo de 1600px
   * e comprime em JPEG (~0.8), retornando a string base64 pura.
   */
  function redimensionarImagem(imagemOuCanvas) {
    return new Promise(function (resolver, rejeitar) {
      try {
        var largura = imagemOuCanvas.naturalWidth || imagemOuCanvas.width;
        var altura = imagemOuCanvas.naturalHeight || imagemOuCanvas.height;

        if (!largura || !altura) {
          rejeitar(new Error('Dimensões da imagem inválidas.'));
          return;
        }

        var proporcao = 1;
        if (largura > LADO_MAXIMO || altura > LADO_MAXIMO) {
          proporcao = largura > altura ? (LADO_MAXIMO / largura) : (LADO_MAXIMO / altura);
        }

        var novaLargura = Math.round(largura * proporcao);
        var novaAltura = Math.round(altura * proporcao);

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
   * Converte um arquivo File/Blob em objeto Image carregado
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
        img.onerror = function () { rejeitar(new Error('Não foi possível decodificar a foto da nota fiscal.')); };
        img.src = leitor.result;
      };
      leitor.onerror = function () { rejeitar(new Error('Falha ao ler o arquivo selecionado.')); };
      leitor.readAsDataURL(arquivo);
    });
  }

  /**
   * Captura foto utilizando o plugin @capacitor/camera (se disponível) ou fallback para input file no navegador
   */
  async function capturarFoto() {
    var cap = window.Capacitor;
    var plugins = cap && cap.Plugins ? cap.Plugins : {};
    var Camera = plugins.Camera || (window.Despensa && window.Despensa.Camera);

    // Se Capacitor Camera estiver presente na plataforma
    if (Camera && typeof Camera.getPhoto === 'function') {
      try {
        var foto = await Camera.getPhoto({
          quality: 85,
          allowEditing: false,
          resultType: 'base64', // Retorna base64 diretamente
          source: 'PROMPT', // Pergunta: Câmera ou Galeria
          width: LADO_MAXIMO,
          correctOrientation: true
        });

        if (foto && foto.base64String) {
          // Se o próprio Capacitor já redimensionou, verificamos se precisa de redimensionamento adicional
          return {
            base64: foto.base64String,
            mimeType: 'image/jpeg'
          };
        }
      } catch (erro) {
        var msg = String(erro && (erro.message || erro));
        if (msg.indexOf('User cancelled') >= 0 || msg.indexOf('cancelled') >= 0) {
          var erroCancelado = new Error('Captura cancelada pelo usuário.');
          erroCancelado.cancelado = true;
          throw erroCancelado;
        }
        console.warn('despensaPlus: falha na câmera nativa, tentando seletor de arquivo.', erro);
      }
    }

    // Fallback: seletor de arquivo HTML5 com captura de câmera no celular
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
        document.body.removeChild(input);
        if (!arquivo) {
          var errCanc = new Error('Nenhuma foto selecionada.');
          errCanc.cancelado = true;
          rejeitar(errCanc);
          return;
        }

        try {
          var img = await carregarArquivoComoImagem(arquivo);
          var redim = await redimensionarImagem(img);
          resolver({
            base64: redim.base64,
            mimeType: 'image/jpeg'
          });
        } catch (err) {
          rejeitar(err);
        }
      };

      input.onerror = function (e) {
        if (input.parentNode) document.body.removeChild(input);
        rejeitar(new Error('Falha ao abrir a câmera ou galeria.'));
      };

      input.click();
    });
  }

  /**
   * Envia a imagem em base64 para o Cloudflare Worker
   */
  async function enviarParaOcr(imagemBase64, mimeType) {
    var config = (window.Despensa && window.Despensa.ocrConfig) || {
      workerUrl: '',
      appToken: ''
    };

    if (!config.workerUrl || config.workerUrl.indexOf('<seu-subdominio>') >= 0) {
      throw new Error(
        'A URL do Cloudflare Worker não está configurada em js/ocr-config.js. ' +
        'Publique o Worker e informe sua URL para usar a leitura por foto.'
      );
    }

    var estaOnline = typeof config.isOnline === 'function'
      ? config.isOnline()
      : (typeof navigator !== 'undefined' && 'onLine' in navigator ? navigator.onLine : true);

    if (!estaOnline) {
      throw new Error('Você está sem conexão com a internet. Verifique sua rede ou use o cadastro manual.');
    }

    var controller = new AbortController();
    var timeoutId = setTimeout(function () {
      controller.abort();
    }, 45000); // 45 segundos para processamento de IA

    try {
      var resposta = await fetch(config.workerUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-App-Token': config.appToken || ''
        },
        body: JSON.stringify({
          imagemBase64: imagemBase64,
          mimeType: mimeType || 'image/jpeg'
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      var contentType = resposta.headers.get('content-type') || '';
      var dados;

      if (contentType.indexOf('application/json') >= 0) {
        dados = await resposta.json();
      } else {
        var texto = await resposta.text();
        throw new Error('O servidor de leitura retornou uma resposta inesperada: ' + texto.slice(0, 150));
      }

      if (!resposta.ok) {
        var msgErro = (dados && dados.erro) || ('Erro do servidor OCR (' + resposta.status + ')');
        throw new Error(msgErro);
      }

      if (!dados || typeof dados !== 'object') {
        throw new Error('A leitura não retornou dados estruturados.');
      }

      return dados;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        throw new Error('O tempo de resposta da leitura esgotou. Tente novamente ou use o cadastro manual.');
      }
      throw err;
    }
  }

  return {
    LADO_MAXIMO: LADO_MAXIMO,
    QUALIDADE_JPEG: QUALIDADE_JPEG,
    redimensionarImagem: redimensionarImagem,
    carregarArquivoComoImagem: carregarArquivoComoImagem,
    capturarFoto: capturarFoto,
    enviarParaOcr: enviarParaOcr
  };
});
