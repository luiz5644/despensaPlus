/*
 * despensaPlus - camada de armazenamento
 * Persistência local (localStorage), CRUD e backup em JSON.
 */
(function (root) {
  'use strict';

  var D = root.Despensa;
  var utils = D.utils;
  var CHAVE = 'despensaPlus:dados:v1';
  var VERSAO = 2;

  function estadoVazio() {
    return { versao: VERSAO, produtos: [], compras: [], sobras: [], apelidos: [] };
  }

  function validarEan(codigo) {
    var digitos = String(codigo == null ? '' : codigo).replace(/\D/g, '');
    if (digitos.length !== 8 && digitos.length !== 13 && digitos.length !== 14) return false;

    var soma = 0;
    var peso = 3;
    for (var i = digitos.length - 2; i >= 0; i -= 1) {
      soma += Number(digitos.charAt(i)) * peso;
      peso = peso === 3 ? 1 : 3;
    }

    return ((10 - (soma % 10)) % 10) === Number(digitos.charAt(digitos.length - 1));
  }

  /**
   * Mantém apenas EAN-8, EAN-13 ou GTIN-14 com dígito verificador válido.
   */
  function normalizarEan(valor) {
    var digitos = String(valor == null ? '' : valor).replace(/\D/g, '');
    if (!digitos) return null;
    if (validarEan(digitos)) return digitos;

    // Leitores que devolvem número podem perder o zero à esquerda.
    if (digitos.length === 12 && validarEan('0' + digitos)) return '0' + digitos;
    if (digitos.length === 13 && validarEan('0' + digitos)) return '0' + digitos;
    return null;
  }

  function normalizarProduto(produto) {
    if (!produto || typeof produto !== 'object') return null;
    var nome = String(produto.nome == null ? '' : produto.nome).trim();
    if (!nome) return null;
    return {
      id: String(produto.id || utils.uid('prod')),
      nome: nome,
      chave: utils.normalizar(nome),
      ean: normalizarEan(produto.ean)
    };
  }

  function normalizarItem(item) {
    if (!item || typeof item !== 'object') return null;
    var nome = String(item.nome == null ? '' : item.nome).trim();
    if (!nome) return null;

    var quantidade = utils.parseNumero(item.quantidade);
    var valorUnitario = utils.parseNumero(item.valorUnitario);

    if (!Number.isFinite(quantidade) || quantidade <= 0) return null;
    if (!Number.isFinite(valorUnitario) || valorUnitario < 0) return null;

    var unidade = String(item.unidade || 'un').toLowerCase().trim();
    var unidadesValidas = ['un', 'kg', 'g', 'l', 'ml', 'pct', 'cx'];
    if (unidadesValidas.indexOf(unidade) === -1) {
      if (unidade.indexOf('kg') >= 0 || unidade.indexOf('kilo') >= 0) unidade = 'kg';
      else if (unidade.indexOf('gram') >= 0 || unidade === 'gr') unidade = 'g';
      else if (unidade.indexOf('lit') >= 0 || unidade === 'lt') unidade = 'l';
      else if (unidade.indexOf('ml') >= 0) unidade = 'ml';
      else if (unidade.indexOf('pac') >= 0 || unidade.indexOf('pct') >= 0) unidade = 'pct';
      else if (unidade.indexOf('cai') >= 0 || unidade.indexOf('cx') >= 0) unidade = 'cx';
      else unidade = 'un';
    }

    return {
      id: String(item.id || utils.uid('item')),
      produtoId: item.produtoId ? String(item.produtoId) : null,
      nome: nome,
      unidade: unidade,
      quantidade: utils.arredondar(quantidade, 3),
      valorUnitario: utils.arredondar(valorUnitario, 2)
    };
  }

  function normalizarCompra(compra) {
    if (!compra || typeof compra !== 'object') {
      throw new Error('Compra inválida.');
    }

    var data = String(compra.data || '');
    if (!utils.dataValidaISO(data)) {
      throw new Error('A compra tem uma data inválida.');
    }

    var itens = Array.isArray(compra.itens)
      ? compra.itens.map(normalizarItem).filter(Boolean)
      : [];

    if (!itens.length) {
      throw new Error('A compra precisa ter pelo menos um item válido.');
    }

    return {
      id: String(compra.id || utils.uid('compra')),
      data: data,
      tipo: compra.tipo === 'avulsa' ? 'avulsa' : 'mensal',
      itens: itens,
      criadoEm: compra.criadoEm || new Date().toISOString()
    };
  }

  function normalizarSobra(sobra) {
    if (!sobra || typeof sobra !== 'object') return null;

    var nome = String(sobra.nome != null ? sobra.nome : (sobra.produto || '')).trim();
    if (!nome) return null;

    var quantidade = utils.parseNumero(sobra.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) return null;

    var data = utils.dataValidaISO(sobra.data) ? sobra.data : utils.hojeISO();
    var status = sobra.status === 'arquivada' ? 'arquivada' : 'ativa';
    var mesReferencia = /^\d{4}-\d{2}$/.test(String(sobra.mesReferencia || ''))
      ? String(sobra.mesReferencia)
      : (status === 'arquivada' ? utils.mesDeISO(data) : null);

    return {
      id: String(sobra.id || utils.uid('sobra')),
      produtoId: sobra.produtoId ? String(sobra.produtoId) : null,
      nome: nome,
      chave: utils.normalizar(nome),
      quantidade: utils.arredondar(quantidade, 3),
      data: data,
      status: status,
      mesReferencia: mesReferencia
    };
  }

  function normalizarApelido(apelido) {
    if (!apelido || typeof apelido !== 'object') return null;
    var texto = String(apelido.textoCupom || apelido.texto || '').trim();
    if (!texto) return null;

    var chaveCupom = utils.normalizar(texto);
    if (!chaveCupom) return null;

    return {
      id: String(apelido.id || utils.uid('apelido')),
      textoCupom: texto,
      chaveCupom: chaveCupom,
      produtoId: apelido.produtoId ? String(apelido.produtoId) : null,
      produtoNome: String(apelido.produtoNome || apelido.nome || '').trim() || null
    };
  }

  function garantirProdutoNoEstado(estado, nome, ean) {
    var limpo = String(nome == null ? '' : nome).trim();
    if (!limpo) return null;

    var eanNormalizado = normalizarEan(ean);
    var chave = utils.normalizar(limpo);
    var existente = estado.produtos.filter(function (produto) {
      return produto.chave === chave;
    })[0];

    if (existente) {
      if (eanNormalizado) existente.ean = eanNormalizado;
      return existente;
    }

    var produto = {
      id: utils.uid('prod'),
      nome: limpo,
      chave: chave,
      ean: eanNormalizado
    };
    estado.produtos.push(produto);
    return produto;
  }

  /**
   * Corrige/valida os dados lidos do armazenamento ou de um backup.
   * Compras inválidas são descartadas em vez de derrubar o app.
   */
  function sanear(dados) {
    var estado = estadoVazio();
    if (!dados || typeof dados !== 'object') return estado;

    var produtos = Array.isArray(dados.produtos)
      ? dados.produtos.map(normalizarProduto).filter(Boolean)
      : [];

    var compras = [];
    if (Array.isArray(dados.compras)) {
      dados.compras.forEach(function (compra) {
        try {
          compras.push(normalizarCompra(compra));
        } catch (erro) {
          // Ignora registros corrompidos, preservando o restante.
        }
      });
    }

    var porChave = {};
    var porId = {};
    produtos.forEach(function (produto) {
      porChave[produto.chave] = produto;
      porId[produto.id] = produto;
    });

    compras.forEach(function (compra) {
      compra.itens.forEach(function (item) {
        var produto = item.produtoId ? porId[item.produtoId] : null;
        if (!produto) {
          produto = porChave[utils.normalizar(item.nome)] || null;
        }
        if (!produto) {
          produto = {
            id: utils.uid('prod'),
            nome: item.nome,
            chave: utils.normalizar(item.nome),
            ean: null
          };
          produtos.push(produto);
          porChave[produto.chave] = produto;
          porId[produto.id] = produto;
        }
        item.produtoId = produto.id;
      });
    });

    var sobras = [];
    if (Array.isArray(dados.sobras)) {
      dados.sobras.forEach(function (sobra) {
        var normalizada = normalizarSobra(sobra);
        if (normalizada) sobras.push(normalizada);
      });
    }

    // Garante que toda sobra aponte para um produto existente.
    var ativasPorProduto = {};
    sobras.forEach(function (sobra) {
      var produto = sobra.produtoId ? porId[sobra.produtoId] : null;
      if (!produto) {
        produto = porChave[utils.normalizar(sobra.nome)] || null;
      }
      if (!produto) {
        produto = {
          id: utils.uid('prod'),
          nome: sobra.nome,
          chave: utils.normalizar(sobra.nome),
          ean: null
        };
        produtos.push(produto);
        porChave[produto.chave] = produto;
        porId[produto.id] = produto;
      }

      sobra.produtoId = produto.id;
      sobra.nome = produto.nome;
      sobra.chave = produto.chave;

      // Duplicatas ativas do mesmo produto são somadas em um único registro.
      if (sobra.status === 'ativa') {
        var existente = ativasPorProduto[produto.id];
        if (existente) {
          existente.quantidade = utils.arredondar(existente.quantidade + sobra.quantidade, 3);
          if (sobra.data < existente.data) existente.data = sobra.data;
        } else {
          ativasPorProduto[produto.id] = sobra;
        }
      }
    });

    var sobrasFinais = Object.keys(ativasPorProduto).map(function (id) {
      return ativasPorProduto[id];
    });
    sobras.forEach(function (sobra) {
      if (sobra.status !== 'ativa') sobrasFinais.push(sobra);
    });

    var apelidos = [];
    if (Array.isArray(dados.apelidos)) {
      dados.apelidos.forEach(function (ap) {
        var normalizado = normalizarApelido(ap);
        if (normalizado) {
          var prod = normalizado.produtoId ? porId[normalizado.produtoId] : null;
          if (prod) {
            normalizado.produtoNome = prod.nome;
          }
          apelidos.push(normalizado);
        }
      });
    }

    estado.produtos = produtos;
    estado.compras = compras;
    estado.sobras = sobrasFinais;
    estado.apelidos = apelidos;
    return estado;
  }

  function carregar() {
    try {
      var bruto = root.localStorage.getItem(CHAVE);
      if (!bruto) return estadoVazio();
      return sanear(JSON.parse(bruto));
    } catch (erro) {
      console.warn('despensaPlus: não foi possível ler os dados salvos.', erro);
      return estadoVazio();
    }
  }

  function salvar(estado) {
    try {
      root.localStorage.setItem(CHAVE, JSON.stringify(estado));
    } catch (erro) {
      console.error('despensaPlus: falha ao salvar dados.', erro);
      throw new Error('Não foi possível salvar. Verifique o espaço livre do aparelho.');
    }
  }

  function listarCompras() {
    return carregar().compras.slice().sort(function (a, b) {
      if (a.data !== b.data) return b.data.localeCompare(a.data);
      return String(b.criadoEm || '').localeCompare(String(a.criadoEm || ''));
    });
  }

  function obterCompra(id) {
    return carregar().compras.filter(function (compra) {
      return compra.id === String(id);
    })[0] || null;
  }

  function salvarCompra(compra) {
    var estado = carregar();
    var normalizada = normalizarCompra(compra);
    var indice = -1;

    for (var i = 0; i < estado.compras.length; i += 1) {
      if (estado.compras[i].id === normalizada.id) {
        indice = i;
        break;
      }
    }

    if (indice >= 0) {
      estado.compras[indice] = normalizada;
    } else {
      estado.compras.push(normalizada);
    }

    normalizada.itens.forEach(function (item) {
      var produto = garantirProdutoNoEstado(estado, item.nome);
      if (produto) item.produtoId = produto.id;
    });

    // Uma nova compra mensal encerra o ciclo das sobras ativas. Elas ficam
    // arquivadas no mês da compra para não serem descontadas outra vez.
    var sobrasArquivadas = 0;
    if (indice < 0 && normalizada.tipo === 'mensal') {
      var mesReferencia = utils.mesDeISO(normalizada.data);
      estado.sobras.forEach(function (sobra) {
        if (sobra.status === 'ativa') {
          sobra.status = 'arquivada';
          sobra.mesReferencia = mesReferencia;
          sobrasArquivadas += 1;
        }
      });
    }

    salvar(estado);
    normalizada.sobrasArquivadas = sobrasArquivadas;
    return normalizada;
  }

  function excluirCompra(id) {
    var estado = carregar();
    var antes = estado.compras.length;
    estado.compras = estado.compras.filter(function (compra) {
      return compra.id !== String(id);
    });
    if (estado.compras.length === antes) return false;
    salvar(estado);
    return true;
  }

  function listarProdutos() {
    return carregar().produtos.slice().sort(function (a, b) {
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }

  function garantirProduto(nome, ean) {
    var estado = carregar();
    var produto = garantirProdutoNoEstado(estado, nome, ean);
    if (produto) salvar(estado);
    return produto;
  }

  function produtoPorEan(ean) {
    var alvo = normalizarEan(ean);
    if (!alvo) return null;
    return carregar().produtos.filter(function (produto) {
      return produto.ean === alvo;
    })[0] || null;
  }

  function definirEanProduto(produtoId, ean) {
    var alvo = normalizarEan(ean);
    if (!alvo) return null;

    var estado = carregar();
    var produto = estado.produtos.filter(function (registro) {
      return registro.id === String(produtoId);
    })[0];
    if (!produto) return null;

    produto.ean = alvo;
    salvar(estado);
    return produto;
  }

  function listarSobras(opcoes) {
    var config = opcoes || {};
    var sobras = carregar().sobras.slice();

    if (config.status) {
      sobras = sobras.filter(function (sobra) {
        return sobra.status === config.status;
      });
    }

    if (config.mes) {
      sobras = sobras.filter(function (sobra) {
        return sobra.mesReferencia === config.mes;
      });
    }

    return sobras.sort(function (a, b) {
      if (a.status !== b.status) return a.status === 'ativa' ? -1 : 1;
      if (a.status === 'arquivada') {
        if (a.mesReferencia !== b.mesReferencia) {
          return String(b.mesReferencia || '').localeCompare(String(a.mesReferencia || ''));
        }
        return String(b.data || '').localeCompare(String(a.data || ''));
      }
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }

  function obterSobra(id) {
    return carregar().sobras.filter(function (sobra) {
      return sobra.id === String(id);
    })[0] || null;
  }

  function sobraAtivaPorNome(nome) {
    var chave = utils.normalizar(nome);
    if (!chave) return null;
    return carregar().sobras.filter(function (sobra) {
      return sobra.status === 'ativa' && sobra.chave === chave;
    })[0] || null;
  }

  function registrarSobra(dados) {
    var estado = carregar();
    var nome = String(dados && dados.nome != null ? dados.nome : '').trim();
    if (!nome) throw new Error('Informe o nome do produto.');

    var quantidade = utils.parseNumero(dados.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      throw new Error('Informe uma quantidade maior que zero.');
    }

    var data = utils.dataValidaISO(dados.data) ? dados.data : utils.hojeISO();
    var produto = garantirProdutoNoEstado(estado, nome);
    var existente = estado.sobras.filter(function (sobra) {
      return sobra.status === 'ativa' &&
        (sobra.produtoId === produto.id || sobra.chave === produto.chave);
    })[0];

    var anterior = 0;
    var sobra;
    var somou = false;

    if (existente) {
      anterior = existente.quantidade;
      existente.quantidade = utils.arredondar(anterior + quantidade, 3);
      existente.data = data;
      existente.nome = produto.nome;
      existente.chave = produto.chave;
      existente.produtoId = produto.id;
      sobra = existente;
      somou = true;
    } else {
      sobra = {
        id: utils.uid('sobra'),
        produtoId: produto.id,
        nome: produto.nome,
        chave: produto.chave,
        quantidade: utils.arredondar(quantidade, 3),
        data: data,
        status: 'ativa',
        mesReferencia: null
      };
      estado.sobras.push(sobra);
    }

    salvar(estado);
    return {
      sobra: sobra,
      somou: somou,
      quantidadeAnterior: anterior,
      quantidadeAdicionada: utils.arredondar(quantidade, 3)
    };
  }

  function atualizarSobra(id, quantidade) {
    var estado = carregar();
    var sobra = estado.sobras.filter(function (registro) {
      return registro.id === String(id);
    })[0];

    if (!sobra) throw new Error('Sobra não encontrada.');
    if (sobra.status !== 'ativa') throw new Error('Só é possível editar sobras ativas.');

    var valor = utils.parseNumero(quantidade);
    if (!Number.isFinite(valor) || valor <= 0) {
      throw new Error('Informe uma quantidade maior que zero.');
    }

    sobra.quantidade = utils.arredondar(valor, 3);
    salvar(estado);
    return sobra;
  }

  function excluirSobra(id) {
    var estado = carregar();
    var sobra = estado.sobras.filter(function (registro) {
      return registro.id === String(id);
    })[0];

    if (!sobra) return false;
    if (sobra.status !== 'ativa') {
      throw new Error('Só é possível excluir sobras ativas.');
    }

    estado.sobras = estado.sobras.filter(function (registro) {
      return registro.id !== sobra.id;
    });
    salvar(estado);
    return true;
  }

  function listarApelidos() {
    return carregar().apelidos.slice();
  }

  function obterApelido(textoCupom) {
    var chave = utils.normalizar(textoCupom);
    if (!chave) return null;
    return carregar().apelidos.filter(function (ap) {
      return ap.chaveCupom === chave;
    })[0] || null;
  }

  function salvarApelido(textoCupom, produtoId, produtoNome) {
    var estado = carregar();
    var chave = utils.normalizar(textoCupom);
    if (!chave || !produtoId) return null;

    var apelido = estado.apelidos.filter(function (ap) {
      return ap.chaveCupom === chave;
    })[0];

    if (apelido) {
      apelido.produtoId = String(produtoId);
      apelido.produtoNome = String(produtoNome || apelido.produtoNome || '');
      apelido.textoCupom = String(textoCupom).trim();
    } else {
      apelido = {
        id: utils.uid('apelido'),
        textoCupom: String(textoCupom).trim(),
        chaveCupom: chave,
        produtoId: String(produtoId),
        produtoNome: String(produtoNome || '')
      };
      estado.apelidos.push(apelido);
    }

    salvar(estado);
    return apelido;
  }

  function removerApelido(id) {
    var estado = carregar();
    var antes = estado.apelidos.length;
    estado.apelidos = estado.apelidos.filter(function (ap) {
      return ap.id !== String(id);
    });
    if (estado.apelidos.length === antes) return false;
    salvar(estado);
    return true;
  }

  function sugerirVinculoProduto(textoCupom, nomeSugerido, ean) {
    var estado = carregar();
    var chaveCupom = utils.normalizar(textoCupom);
    var chaveSugerida = utils.normalizar(nomeSugerido);
    var eanNormalizado = normalizarEan(ean);

    if (eanNormalizado) {
      var prodEan = estado.produtos.filter(function (p) { return p.ean === eanNormalizado; })[0];
      if (prodEan) {
        return { produto: prodEan, origem: 'ean', confianca: 'alta' };
      }
    }

    if (chaveCupom) {
      var ap = estado.apelidos.filter(function (a) { return a.chaveCupom === chaveCupom; })[0];
      if (ap && ap.produtoId) {
        var prodAp = estado.produtos.filter(function (p) { return p.id === ap.produtoId; })[0];
        if (prodAp) {
          return { produto: prodAp, origem: 'apelido', confianca: 'alta' };
        }
      }
    }

    var matchExato = estado.produtos.filter(function (p) {
      return p.chave === chaveCupom || (chaveSugerida && p.chave === chaveSugerida);
    })[0];
    if (matchExato) {
      return { produto: matchExato, origem: 'exato', confianca: 'alta' };
    }

    var termos = (chaveSugerida + ' ' + chaveCupom).split(/[^a-z0-9]+/i).filter(function (t) {
      return t.length >= 3 && !/^\d+$/.test(t) && !/^(kg|pct|und|un|cx|g|ml|litro|tipo|tp)$/.test(t);
    });

    var melhor = null;
    var maxScore = 0;

    estado.produtos.forEach(function (prod) {
      var termosProd = prod.chave.split(/[^a-z0-9]+/i).filter(Boolean);
      var score = 0;
      termos.forEach(function (t) {
        termosProd.forEach(function (tp) {
          if (tp === t) score += 3;
          else if (tp.indexOf(t) === 0 || t.indexOf(tp) === 0) score += 1;
        });
      });

      if (score > maxScore) {
        maxScore = score;
        melhor = prod;
      }
    });

    if (melhor && maxScore >= 3) {
      return { produto: melhor, origem: 'similaridade', confianca: maxScore >= 6 ? 'alta' : 'media' };
    }

    return { produto: null, origem: 'novo', confianca: 'nenhuma' };
  }

  function exportar() {
    return JSON.stringify(carregar(), null, 2);
  }

  function importar(texto) {
    var dados;
    try {
      dados = JSON.parse(texto);
    } catch (erro) {
      throw new Error('O conteúdo não é um JSON válido.');
    }

    if (!dados || typeof dados !== 'object' ||
        (!Array.isArray(dados.compras) && !Array.isArray(dados.sobras) && !Array.isArray(dados.apelidos))) {
      throw new Error('Formato de backup inválido. Esperado um objeto com a lista "compras".');
    }

    var estado = sanear(dados);
    if (!estado.compras.length && !estado.sobras.length && !estado.apelidos.length) {
      throw new Error('O backup não contém nenhuma compra, sobra ou apelido válido.');
    }

    salvar(estado);
    return {
      compras: estado.compras.length,
      produtos: estado.produtos.length,
      sobras: estado.sobras.length,
      apelidos: estado.apelidos.length
    };
  }

  function apagarTudo() {
    try {
      root.localStorage.removeItem(CHAVE);
    } catch (erro) {
      throw new Error('Não foi possível apagar os dados.');
    }
  }

  function estatisticas() {
    var estado = carregar();
    var meses = {};
    estado.compras.forEach(function (compra) {
      meses[utils.mesDeISO(compra.data)] = true;
    });
    estado.sobras.forEach(function (sobra) {
      if (sobra.status === 'arquivada' && sobra.mesReferencia) {
        meses[sobra.mesReferencia] = true;
      }
    });
    return {
      compras: estado.compras.length,
      produtos: estado.produtos.length,
      sobras: estado.sobras.length,
      sobrasAtivas: estado.sobras.filter(function (sobra) {
        return sobra.status === 'ativa';
      }).length,
      apelidos: (estado.apelidos || []).length,
      meses: Object.keys(meses).length
    };
  }

  D.storage = {
    CHAVE: CHAVE,
    carregar: carregar,
    listarCompras: listarCompras,
    obterCompra: obterCompra,
    salvarCompra: salvarCompra,
    excluirCompra: excluirCompra,
    listarProdutos: listarProdutos,
    garantirProduto: garantirProduto,
    produtoPorEan: produtoPorEan,
    definirEanProduto: definirEanProduto,
    listarSobras: listarSobras,
    obterSobra: obterSobra,
    sobraAtivaPorNome: sobraAtivaPorNome,
    registrarSobra: registrarSobra,
    atualizarSobra: atualizarSobra,
    excluirSobra: excluirSobra,
    listarApelidos: listarApelidos,
    obterApelido: obterApelido,
    salvarApelido: salvarApelido,
    removerApelido: removerApelido,
    sugerirVinculoProduto: sugerirVinculoProduto,
    exportar: exportar,
    importar: importar,
    apagarTudo: apagarTudo,
    estatisticas: estatisticas
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
