/*
 * despensaPlus - camada de armazenamento
 * Persistência local (localStorage), CRUD e backup em JSON.
 */
(function (root) {
  'use strict';

  var D = root.Despensa;
  var utils = D.utils;
  var CHAVE = 'despensaPlus:dados:v1';
  var VERSAO = 1;

  function estadoVazio() {
    return { versao: VERSAO, produtos: [], compras: [] };
  }

  function normalizarProduto(produto) {
    if (!produto || typeof produto !== 'object') return null;
    var nome = String(produto.nome == null ? '' : produto.nome).trim();
    if (!nome) return null;
    return {
      id: String(produto.id || utils.uid('prod')),
      nome: nome,
      chave: utils.normalizar(nome)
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

    return {
      id: String(item.id || utils.uid('item')),
      produtoId: item.produtoId ? String(item.produtoId) : null,
      nome: nome,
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

  function garantirProdutoNoEstado(estado, nome) {
    var limpo = String(nome == null ? '' : nome).trim();
    if (!limpo) return null;

    var chave = utils.normalizar(limpo);
    var existente = estado.produtos.filter(function (produto) {
      return produto.chave === chave;
    })[0];

    if (existente) return existente;

    var produto = {
      id: utils.uid('prod'),
      nome: limpo,
      chave: chave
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
            chave: utils.normalizar(item.nome)
          };
          produtos.push(produto);
          porChave[produto.chave] = produto;
          porId[produto.id] = produto;
        }
        item.produtoId = produto.id;
      });
    });

    estado.produtos = produtos;
    estado.compras = compras;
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

    salvar(estado);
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

  function garantirProduto(nome) {
    var estado = carregar();
    var produto = garantirProdutoNoEstado(estado, nome);
    if (produto) salvar(estado);
    return produto;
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

    if (!dados || typeof dados !== 'object' || !Array.isArray(dados.compras)) {
      throw new Error('Formato de backup inválido. Esperado um objeto com a lista "compras".');
    }

    var estado = sanear(dados);
    if (!estado.compras.length) {
      throw new Error('O backup não contém nenhuma compra válida.');
    }

    salvar(estado);
    return {
      compras: estado.compras.length,
      produtos: estado.produtos.length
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
    return {
      compras: estado.compras.length,
      produtos: estado.produtos.length,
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
    exportar: exportar,
    importar: importar,
    apagarTudo: apagarTudo,
    estatisticas: estatisticas
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
