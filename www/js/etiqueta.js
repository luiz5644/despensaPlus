/*
 * despensaPlus - leitura de etiqueta de preço de gôndola
 *
 * Funções puras (parse de preço pt-BR, validação de EAN, normalização da
 * resposta do Worker e conversão para item de compra) para poderem ser
 * testadas no Node e reutilizadas no app.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./utils.js'));
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.etiqueta = factory(root.Despensa.utils);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (utils) {
  'use strict';

  var UNIDADES = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'];

  function textoOuNull(valor) {
    if (valor == null) return null;
    var texto = String(valor).trim();
    return texto ? texto : null;
  }

  function arredondar(valor, casas) {
    if (utils && typeof utils.arredondar === 'function') {
      return utils.arredondar(valor, casas);
    }
    var numero = Number(valor);
    if (!Number.isFinite(numero)) return 0;
    var fator = Math.pow(10, casas == null ? 2 : casas);
    return Math.round((numero + Number.EPSILON) * fator) / fator;
  }

  function normalizarTexto(valor) {
    if (utils && typeof utils.normalizar === 'function') return utils.normalizar(valor);
    return String(valor == null ? '' : valor)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Converte preços de etiqueta em número.
   *
   * Aceita "R$ 33,69", "21,69", "1.234,56", "3369" (últimos dois dígitos são
   * centavos) e também dois argumentos, como parsePreco('33', '69').
   */
  function parsePreco(valor, centavos) {
    if (centavos !== undefined && centavos !== null && String(centavos).trim() !== '') {
      var parteInteira = String(valor == null ? '' : valor).trim();
      if (!/[.,]/.test(parteInteira)) {
        var reais = parsePreco(parteInteira);
        var digitosCentavos = String(centavos).replace(/\D/g, '');
        if (reais != null && digitosCentavos) {
          var sinal = reais < 0 ? -1 : 1;
          var centavosNumero = Number('0.' + digitosCentavos.slice(0, 2).padStart(2, '0'));
          return arredondar(sinal * (Math.floor(Math.abs(reais)) + centavosNumero), 2);
        }
      }
    }

    if (typeof valor === 'number') {
      return Number.isFinite(valor) ? arredondar(valor, 2) : null;
    }

    var texto = String(valor == null ? '' : valor).trim();
    if (!texto) return null;

    texto = texto.replace(/r\$/gi, '').replace(/\s|\u00a0/g, '');
    var negativo = texto.charAt(0) === '-';
    texto = texto.replace(/[^0-9.,]/g, '');
    if (!texto) return null;

    if (texto.indexOf(',') >= 0) {
      texto = texto.replace(/\./g, '').replace(',', '.');
    } else {
      var partes = texto.split('.');
      if (partes.length > 2) {
        var decimal = partes.pop();
        texto = partes.join('') + '.' + decimal;
      } else if (partes.length === 2 && partes[1].length === 3) {
        // "1.234" costuma ser milhar em etiqueta, não 1,234.
        texto = partes.join('');
      } else if (partes.length === 1 && texto.length >= 3) {
        // "3369" -> 33,69. Etiquetas costumam separar os centavos.
        texto = texto.slice(0, -2) + '.' + texto.slice(-2);
      }
    }

    var numero = Number(texto);
    if (!Number.isFinite(numero)) return null;
    if (negativo) numero = -numero;
    return arredondar(numero, 2);
  }

  /**
   * Valida o dígito verificador de EAN-8, EAN-13 e GTIN-14.
   */
  function validarEan(codigo) {
    var digitos = String(codigo == null ? '' : codigo).replace(/\D/g, '');
    if (digitos.length !== 8 && digitos.length !== 13 && digitos.length !== 14) return false;

    var soma = 0;
    var peso = 3;
    for (var i = digitos.length - 2; i >= 0; i -= 1) {
      soma += Number(digitos.charAt(i)) * peso;
      peso = peso === 3 ? 1 : 3;
    }

    var verificador = (10 - (soma % 10)) % 10;
    return verificador === Number(digitos.charAt(digitos.length - 1));
  }

  function normalizarCodigoBarras(valor) {
    var digitos = String(valor == null ? '' : valor).replace(/\D/g, '');
    if (!digitos) return { codigo: null, confiavel: false };

    var candidatos = [digitos];
    // Alguns leitores perdem o zero à esquerda ao devolver número.
    if (digitos.length === 7) candidatos.push('0' + digitos);
    if (digitos.length === 12) candidatos.push('0' + digitos);
    if (digitos.length === 13) candidatos.push('0' + digitos);

    for (var i = 0; i < candidatos.length; i += 1) {
      if (validarEan(candidatos[i])) {
        return { codigo: candidatos[i], confiavel: true };
      }
    }

    return { codigo: null, confiavel: false };
  }

  function normalizarUnidade(valor) {
    var texto = normalizarTexto(valor);
    if (!texto) return 'un';
    if (texto.indexOf('kg') >= 0 || texto.indexOf('kilo') >= 0) return 'kg';
    if (texto.indexOf('ml') >= 0) return 'ml';
    if (texto.indexOf('gram') >= 0 || texto === 'g' || texto === 'gr') return 'g';
    if (texto.indexOf('lit') >= 0 || texto === 'l' || texto === 'lt') return 'l';
    if (texto.indexOf('pac') >= 0 || texto.indexOf('pct') >= 0) return 'pct';
    if (texto.indexOf('caixa') >= 0 || texto.indexOf('cai') >= 0 || texto === 'cx') return 'cx';
    return 'un';
  }

  function dataISOValida(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
    var partes = String(iso).split('-');
    var ano = Number(partes[0]);
    var mes = Number(partes[1]);
    var dia = Number(partes[2]);
    var data = new Date(ano, mes - 1, dia);
    return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
  }

  function normalizarData(valor) {
    var texto = textoOuNull(valor);
    if (!texto) return null;

    texto = texto.split(/[ T]/)[0].trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return dataISOValida(texto) ? texto : null;
    }

    var isoCompacta = texto.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (isoCompacta) {
      var iso = isoCompacta[1] + '-' + isoCompacta[2] + '-' + isoCompacta[3];
      return dataISOValida(iso) ? iso : null;
    }

    var brasileira = texto.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if (brasileira) {
      var dia = Number(brasileira[1]);
      var mes = Number(brasileira[2]);
      var ano = Number(brasileira[3]);
      if (ano < 100) ano += 2000;
      var montada = String(ano).padStart(4, '0') + '-' +
        String(mes).padStart(2, '0') + '-' +
        String(dia).padStart(2, '0');
      return dataISOValida(montada) ? montada : null;
    }

    return null;
  }

  /**
   * Normaliza a resposta crua do Worker para o formato usado pelo app.
   */
  function normalizarResposta(dados) {
    var bruto = dados && typeof dados === 'object' ? dados : {};

    var nomeEtiqueta = textoOuNull(bruto.nome_etiqueta || bruto.nome);
    var nomeSugerido = textoOuNull(bruto.nome_sugerido) || nomeEtiqueta;
    var preco = parsePreco(bruto.preco);
    if (preco == null) preco = parsePreco(bruto.valor);
    var precoPromocional = parsePreco(bruto.preco_promocional);
    if (precoPromocional != null && precoPromocional <= 0) precoPromocional = null;

    var codigo = normalizarCodigoBarras(bruto.codigo_barras || bruto.ean);

    return {
      nome_etiqueta: nomeEtiqueta,
      nome_sugerido: nomeSugerido,
      marca: textoOuNull(bruto.marca),
      embalagem: textoOuNull(bruto.embalagem),
      preco: preco,
      unidade_preco: normalizarUnidade(bruto.unidade_preco || bruto.unidade),
      preco_promocional: precoPromocional,
      codigo_barras: codigo.codigo,
      codigo_barras_confiavel: codigo.confiavel,
      codigo_interno: textoOuNull(bruto.codigo_interno),
      data_etiqueta: normalizarData(bruto.data_etiqueta || bruto.data)
    };
  }

  function etiquetaVazia() {
    return normalizarResposta({});
  }

  function precoEfetivo(etiqueta) {
    if (!etiqueta) return null;
    var preco = parsePreco(etiqueta.preco);
    var promo = parsePreco(etiqueta.preco_promocional);
    if (promo != null && promo > 0 && (preco == null || promo <= preco)) return promo;
    return preco;
  }

  function unidadeDe(etiqueta) {
    if (!etiqueta) return 'un';
    return normalizarUnidade(etiqueta.unidade_preco);
  }

  /**
   * Converte a etiqueta em um item de compra no formato do app.
   */
  function paraItem(etiqueta, opcoes) {
    var config = opcoes || {};
    var nome = textoOuNull(config.nome) ||
      (etiqueta && (etiqueta.nome_sugerido || etiqueta.nome_etiqueta)) ||
      '';

    var quantidade = Number(config.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) quantidade = 1;

    var valor = config.valorUnitario != null
      ? parsePreco(config.valorUnitario)
      : precoEfetivo(etiqueta);
    if (valor == null || !Number.isFinite(valor) || valor < 0) valor = 0;

    return {
      produtoId: config.produtoId || null,
      nome: nome,
      quantidade: arredondar(quantidade, 3),
      valorUnitario: arredondar(valor, 2)
    };
  }

  /**
   * Procura um produto pelo EAN validado; se não encontrar, usa a sugestão
   * por nome já existente no storage.
   */
  function sugerirProduto(etiqueta, storage) {
    if (!storage) return { produto: null, origem: 'novo', confianca: 'nenhuma' };

    if (etiqueta && etiqueta.codigo_barras_confiavel && etiqueta.codigo_barras &&
        typeof storage.produtoPorEan === 'function') {
      var porEan = storage.produtoPorEan(etiqueta.codigo_barras);
      if (porEan) return { produto: porEan, origem: 'ean', confianca: 'alta' };
    }

    var nome = etiqueta && (etiqueta.nome_sugerido || etiqueta.nome_etiqueta);
    if (!nome) return { produto: null, origem: 'novo', confianca: 'nenhuma' };

    if (typeof storage.sugerirVinculoProduto === 'function') {
      return storage.sugerirVinculoProduto(
        nome,
        nome,
        etiqueta && etiqueta.codigo_barras_confiavel ? etiqueta.codigo_barras : null
      );
    }

    return { produto: null, origem: 'novo', confianca: 'nenhuma' };
  }

  /**
   * Último preço pago pelo produto, considerando o histórico de compras.
   */
  function ultimoPrecoPago(compras, nomeOuChave) {
    var alvo = normalizarTexto(nomeOuChave);
    if (!alvo) return null;

    var lista = (compras || []).slice().sort(function (a, b) {
      if (a.data !== b.data) return String(b.data || '').localeCompare(String(a.data || ''));
      return String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''));
    });

    for (var i = 0; i < lista.length; i += 1) {
      var itens = lista[i] && Array.isArray(lista[i].itens) ? lista[i].itens : [];
      for (var j = 0; j < itens.length; j += 1) {
        var item = itens[j];
        if (normalizarTexto(item.nome) !== alvo) continue;
        var valor = Number(item.valorUnitario);
        if (Number.isFinite(valor) && valor > 0) return arredondar(valor, 2);
      }
    }

    return null;
  }

  /**
   * Considera "muito diferente" uma variação de pelo menos 20% e R$ 1,00
   * (ou R$ 0,50 em produtos muito baratos).
   */
  function precoMuitoDiferente(preco, referencia) {
    var atual = Number(preco);
    var anterior = Number(referencia);
    if (!Number.isFinite(atual) || !Number.isFinite(anterior)) return false;
    if (atual <= 0 || anterior <= 0) return false;

    var diferenca = Math.abs(atual - anterior);
    var minimo = anterior >= 10 ? 1 : 0.5;
    return diferenca >= minimo && (diferenca / anterior) >= 0.2;
  }

  return {
    UNIDADES: UNIDADES,
    parsePreco: parsePreco,
    validarEan: validarEan,
    normalizarCodigoBarras: normalizarCodigoBarras,
    normalizarUnidade: normalizarUnidade,
    normalizarData: normalizarData,
    normalizarResposta: normalizarResposta,
    etiquetaVazia: etiquetaVazia,
    precoEfetivo: precoEfetivo,
    unidadeDe: unidadeDe,
    paraItem: paraItem,
    sugerirProduto: sugerirProduto,
    ultimoPrecoPago: ultimoPrecoPago,
    precoMuitoDiferente: precoMuitoDiferente
  };
});
