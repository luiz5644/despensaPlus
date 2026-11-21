/*
 * despensaPlus - utilitários gerais
 * Formatação pt-BR, datas, números e textos.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Despensa = root.Despensa || {};
    root.Despensa.utils = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MESES = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ];
  var MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  var formatoMoeda = null;
  var formatoQuantidade = null;

  try {
    formatoMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    formatoQuantidade = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
  } catch (erro) {
    formatoMoeda = null;
    formatoQuantidade = null;
  }

  function uid(prefixo) {
    return (prefixo || 'id') + '_' + Date.now().toString(36) + '_' +
      Math.random().toString(36).slice(2, 8);
  }

  function normalizar(texto) {
    return String(texto == null ? '' : texto)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function capitalizar(texto) {
    var valor = String(texto == null ? '' : texto);
    return valor.charAt(0).toUpperCase() + valor.slice(1);
  }

  function paraISO(data) {
    var ano = data.getFullYear();
    var mes = String(data.getMonth() + 1).padStart(2, '0');
    var dia = String(data.getDate()).padStart(2, '0');
    return ano + '-' + mes + '-' + dia;
  }

  function hojeISO() {
    return paraISO(new Date());
  }

  function dataValidaISO(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var partes = iso.split('-');
    var ano = Number(partes[0]);
    var mes = Number(partes[1]);
    var dia = Number(partes[2]);
    var data = new Date(ano, mes - 1, dia);
    return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
  }

  function dataDeISO(iso) {
    if (!dataValidaISO(iso)) return null;
    var partes = iso.split('-');
    return new Date(Number(partes[0]), Number(partes[1]) - 1, Number(partes[2]));
  }

  function formatarData(iso) {
    if (!dataValidaISO(iso)) return '';
    var partes = iso.split('-');
    return partes[2] + '/' + partes[1] + '/' + partes[0];
  }

  function formatarDataCurta(iso) {
    if (!dataValidaISO(iso)) return '';
    var partes = iso.split('-');
    return partes[2] + '/' + partes[1];
  }

  function mesDeISO(iso) {
    return String(iso || '').slice(0, 7);
  }

  function mesAtual() {
    return mesDeISO(hojeISO());
  }

  function somarMeses(anoMes, delta) {
    var partes = String(anoMes).split('-');
    var ano = Number(partes[0]);
    var mes = Number(partes[1]);
    var total = ano * 12 + (mes - 1) + Number(delta || 0);
    var novoAno = Math.floor(total / 12);
    var novoMes = total - novoAno * 12;
    return novoAno + '-' + String(novoMes + 1).padStart(2, '0');
  }

  function mesAnterior(anoMes) {
    return somarMeses(anoMes, -1);
  }

  function nomeDoMes(anoMes) {
    var mes = Number(String(anoMes).split('-')[1]);
    return MESES[mes - 1] || '';
  }

  function formatarMes(anoMes, opcoes) {
    if (!anoMes || !/^\d{4}-\d{2}$/.test(String(anoMes))) return '';
    var partes = String(anoMes).split('-');
    var ano = Number(partes[0]);
    var mes = Number(partes[1]);
    if (opcoes && opcoes.curto) return (MESES_CURTOS[mes - 1] || '') + '/' + ano;
    return (MESES[mes - 1] || '') + ' de ' + ano;
  }

  function formatarMoeda(valor) {
    var numero = Number(valor);
    if (!Number.isFinite(numero)) numero = 0;
    if (formatoMoeda) return formatoMoeda.format(numero);
    return 'R$ ' + numero.toFixed(2).replace('.', ',');
  }

  function formatarQuantidade(valor) {
    var numero = Number(valor);
    if (!Number.isFinite(numero)) numero = 0;
    if (formatoQuantidade) return formatoQuantidade.format(numero);
    return String(numero).replace('.', ',');
  }

  /**
   * Aceita "1,5", "1.234,56", "R$ 12,90", "12.90" e números.
   */
  function parseNumero(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;
    if (valor == null) return NaN;

    var texto = String(valor).trim().replace(/r\$/gi, '').replace(/\s/g, '');
    if (!texto) return NaN;

    var negativo = texto.charAt(0) === '-';
    texto = texto.replace(/-/g, '');

    if (texto.indexOf(',') >= 0) {
      texto = texto.replace(/\./g, '').replace(',', '.');
    }

    texto = texto.replace(/[^0-9.]/g, '');
    var partes = texto.split('.');
    if (partes.length > 2) {
      var decimal = partes.pop();
      texto = partes.join('') + '.' + decimal;
    }

    var numero = Number(texto);
    if (!Number.isFinite(numero)) return NaN;
    return negativo ? -numero : numero;
  }

  function arredondar(valor, casas) {
    var numero = Number(valor);
    if (!Number.isFinite(numero)) return 0;
    var fator = Math.pow(10, casas == null ? 2 : casas);
    return Math.round((numero + Number.EPSILON) * fator) / fator;
  }

  function escapeHtml(valor) {
    return String(valor == null ? '' : valor).replace(/[&<>"']/g, function (caractere) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[caractere];
    });
  }

  function plural(numero, singular, pluralTexto) {
    return Number(numero) === 1 ? singular : pluralTexto;
  }

  return {
    MESES: MESES,
    MESES_CURTOS: MESES_CURTOS,
    uid: uid,
    normalizar: normalizar,
    capitalizar: capitalizar,
    paraISO: paraISO,
    hojeISO: hojeISO,
    dataValidaISO: dataValidaISO,
    dataDeISO: dataDeISO,
    formatarData: formatarData,
    formatarDataCurta: formatarDataCurta,
    mesDeISO: mesDeISO,
    mesAtual: mesAtual,
    somarMeses: somarMeses,
    mesAnterior: mesAnterior,
    nomeDoMes: nomeDoMes,
    formatarMes: formatarMes,
    formatarMoeda: formatarMoeda,
    formatarQuantidade: formatarQuantidade,
    parseNumero: parseNumero,
    arredondar: arredondar,
    escapeHtml: escapeHtml,
    plural: plural
  };
});
