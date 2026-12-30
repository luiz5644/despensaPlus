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
    var valores = partes.map(function (p) { return numeros[p]; });
    if (valores.length > 1) {
      var i = 0;
      if (valores[i] >= 100) i++;
      if (i < valores.length && valores[i] >= 20 && valores[i] < 100 && valores[i] % 10 === 0) i++;
      if (i < valores.length && valores[i] < 20) i++;
      if (i !== valores.length) return NaN;
    }
    return valores.reduce(function (n, v) { return n + v; }, 0);
  }
  function chaveNome(texto) {
    return D.utils.normalizar(texto).replace(/\b(mucarela|mussarela|mussarella|mozzarella|mozzarela|mozarela|muzzarela|mucarella|muzzarella)s?\b/g, 'mucarela');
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
    var originalLimpo = String(frase || '').trim().replace(/[.!?]+$/, '');
    var palavrasOriginais = originalLimpo.replace(/[,;:](?=\s|$)/g, ' ').split(/\s+/).filter(Boolean);
    var tokens = palavrasOriginais.map(function (p) { return D.utils.normalizar(p); });
    if (!tokens.length) return null;
    var valorExplicito = null;
    var moeda = tokens.findIndex(function (p) { return p === 'reais' || p === 'real'; });
    if (moeda > 0) {
      var inicio = moeda - 1;
      for (var j = moeda - 1; j >= 0 && moeda - j <= 7; j--) {
        var candidato = numero(tokens.slice(j, moeda).join(' '));
        if (Number.isFinite(candidato)) inicio = j;
      }
      var trecho = tokens.slice(inicio, moeda).join(' ');
      if (inicio >= 2 && tokens[inicio - 1] === 'e') {
        var baseDecimal = numero(tokens[inicio - 2]);
        var fracaoDecimal = numero(trecho);
        if (baseDecimal >= 0 && baseDecimal < 20 && fracaoDecimal >= 10 && fracaoDecimal < 100) {
          trecho = tokens[inicio - 2] + ' e ' + trecho;
          inicio -= 2;
        }
      }
      var depois = tokens.slice(moeda + 1).join(' ').replace(/^e\s+/, '').replace(/\s+cada$/, '');
      if (depois) {
        var centavos = depois.match(/^(.+?)\s+centavos$/);
        var c = centavos ? numero(centavos[1]) : NaN;
        if (!Number.isFinite(c) || c < 0 || c >= 100) return null;
        valorExplicito = numero(trecho) + c / 100;
      } else valorExplicito = preco(trecho);
      tokens = tokens.slice(0, inicio);
      if (tokens[tokens.length - 1] === 'por' || tokens[tokens.length - 1] === 'e' ||
          tokens[tokens.length - 1] === 'preco' || tokens[tokens.length - 1] === 'valor' ||
          tokens[tokens.length - 1] === 'a' || tokens[tokens.length - 1] === 'de') tokens.pop();
    } else if (tokens.length > 1) {
      var ultimoToken = tokens[tokens.length - 1];
      var marcador = tokens[tokens.length - 2];
      if (/^\d+[,.]\d{1,2}$/.test(ultimoToken) ||
          (/^\d+$/.test(ultimoToken) && (marcador === 'r$' || marcador === 'por'))) {
        valorExplicito = Number(ultimoToken.replace(',', '.'));
        tokens.pop();
        if (['r$', 'por', 'a'].indexOf(tokens[tokens.length - 1]) >= 0) tokens.pop();
      }
    }
    if (valorExplicito !== null) {
      var qtd = 1;
      if (tokens.length > 1) {
        var primeiro = numero(tokens[0]);
        var ultimo = numero(tokens[tokens.length - 1]);
        if (Number.isFinite(primeiro) && primeiro > 0) { qtd = primeiro; tokens.shift(); }
        else if (Number.isFinite(ultimo) && ultimo > 0) { qtd = ultimo; tokens.pop(); }
      }
      if (tokens[0] === 'uma' || tokens[0] === 'um') tokens.shift();
      if (!tokens.length || !Number.isFinite(valorExplicito) || valorExplicito < 0) return null;
      var nomeFalado = tokens.map(function (t) {
        var indice = palavrasOriginais.findIndex(function (p) { return D.utils.normalizar(p) === t; });
        return indice >= 0 ? palavrasOriginais[indice] : t;
      }).join(' ');
      var encontrado = itens.filter(function (p) { return chaveNome(p.nome) === chaveNome(nomeFalado); })[0];
      var nomeFinal = encontrado ? encontrado.nome :
        (chaveNome(nomeFalado) === 'mucarela' ? 'Muçarela' : D.utils.capitalizar(nomeFalado));
      return { nome: nomeFinal, quantidade: qtd, valorUnitario: valorExplicito, sugerido: false };
    }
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
  function melhorAlternativa(frases, itens) {
    var melhor = null;
    (frases || []).slice(0, 5).forEach(function (frase, indice) {
      if (!frase) return;
      var dados = interpretar(frase, itens);
      if (!dados) return;
      var conhecido = itens.some(function (p) { return chaveNome(p.nome) === chaveNome(dados.nome); });
      var pontos = (conhecido ? 4 : 0) + (dados.valorUnitario != null && !dados.sugerido ? 3 : 0) -
        (dados.valorUnitario == null ? 2 : 0) - indice * 0.1;
      if (!melhor || pontos > melhor.pontos) melhor = { texto: frase, dados: dados, pontos: pontos };
    });
    return melhor;
  }
  D.compraRapida = { catalogo: catalogo, interpretar: interpretar, melhorAlternativa: melhorAlternativa };
})(window.Despensa);
