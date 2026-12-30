/* Interpretação local de frases curtas e sugestões do histórico. */
(function (D) {
  'use strict';
  var numeros = {
    zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5,
    seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
    treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
    dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30,
    quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80,
    noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300,
    quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700,
    oitocentos: 800, novecentos: 900
  };
  function numero(texto) {
    var s = D.utils.normalizar(texto).replace(/\s+e\s+/g, ' ').trim();
    if (/^\d+([,.]\d+)?$/.test(s)) return Number(s.replace(',', '.'));
    var partes = s.split(/\s+/);
    if (!s || partes.some(function (p) { return !Object.prototype.hasOwnProperty.call(numeros, p); })) return NaN;
    return partes.reduce(function (n, p) { return n + numeros[p]; }, 0);
  }
  function catalogo(compras) {
    var mapa = {};
    compras.forEach(function (compra) {
      (compra.itens || []).forEach(function (item) {
        var chave = D.utils.normalizar(item.nome);
        if (!chave) return;
        if (!mapa[chave]) mapa[chave] = { nome: item.nome, chave: chave, preco: item.valorUnitario, frequencia: 0 };
        mapa[chave].frequencia++;
      });
    });
    return Object.keys(mapa).map(function (k) { return mapa[k]; }).sort(function (a, b) {
      return b.frequencia - a.frequencia;
    });
  }
  function preco(texto) {
    var s = texto.replace(/\b(cada|reais|real)\b/g, '').trim();
    var m = s.match(/^(.*?)\s+(?:e\s+)?(.+?)\s+centavos$/);
    if (m) {
      var reais = numero(m[1]), centavos = numero(m[2]);
      return Number.isFinite(reais) && centavos >= 0 && centavos < 100 ? reais + centavos / 100 : NaN;
    }
    var decimalFalado = s.match(/^(.+?)\s+e\s+(.+)$/);
    if (decimalFalado) {
      var inteiro = numero(decimalFalado[1]), fracao = numero(decimalFalado[2]);
      if (inteiro >= 20 && inteiro < 100 && inteiro % 10 === 0 && fracao > 0 && fracao < 10) {
        return inteiro + fracao;
      }
      if (Number.isFinite(inteiro) && fracao >= 0 && fracao < 100 &&
          (fracao >= 10 || /^(zero|cinco|um|dois|tres|quatro|seis|sete|oito|nove)$/.test(decimalFalado[2]))) {
        var casas = fracao < 10 ? 1 : 2;
        return inteiro + fracao / Math.pow(10, casas);
      }
    }
    return numero(s);
  }
  function interpretar(frase, itens) {
    var original = String(frase || '').trim().replace(/[.!?]+$/, '');
    var s = D.utils.normalizar(original).replace(/r\$/g, '').replace(/[,;]\s*(?=[a-z])/g, ' ').trim();
    if (!s) return null;
    var conhecidos = itens.slice().sort(function (a, b) { return b.chave.length - a.chave.length; });
    var conhecido = conhecidos.filter(function (p) { return s === p.chave || s.indexOf(p.chave + ' ') === 0; })[0];
    var nome, resto;
    if (conhecido) {
      nome = conhecido.nome;
      resto = s.slice(conhecido.chave.length).trim();
    } else {
      var partes = s.match(/^(.+?)\s+(?:quantidade\s+)?(\d+(?:[,.]\d+)?|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\s|$)/);
      if (partes) {
        var palavrasNome = partes[1].split(/\s+/).length;
        nome = D.utils.capitalizar(original.split(/\s+/).slice(0, palavrasNome).join(' ').replace(/[,;:]+$/, ''));
        resto = s.slice(partes[1].length).trim();
      } else {
        nome = D.utils.capitalizar(original.replace(/[,;:]+$/, ''));
        resto = '';
      }
    }
    resto = resto.replace(/^quantidade\s+/, '');
    var quantidade = 1, valor = null;
    if (resto) {
      var separado = resto.match(/^(.+?)\s+(?:por|a|preco|valor|de)\s+(.+)$/);
      if (separado) {
        quantidade = numero(separado[1]);
        valor = preco(separado[2]);
      } else {
        var palavras = resto.split(' ');
        quantidade = numero(palavras.shift());
        var cauda = palavras.join(' ').replace(/^(por|a|preco|valor|de)\s+/, '');
        if (cauda) valor = preco(cauda);
      }
      if (!Number.isFinite(quantidade) || quantidade <= 0 || (valor !== null && (!Number.isFinite(valor) || valor < 0))) return null;
    }
    return { nome: nome, quantidade: quantidade, valorUnitario: valor === null && conhecido ? conhecido.preco : valor,
      sugerido: valor === null && Boolean(conhecido) };
  }
  D.compraRapida = { catalogo: catalogo, interpretar: interpretar };
})(window.Despensa);
