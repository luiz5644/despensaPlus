# despensaPlus 🛒📦

App mobile para controle de compras de supermercado e despensa, desenvolvido com **HTML, CSS e JavaScript puro** (sem frameworks pesados), pensado para celular, empacotado para Android via **Capacitor** e com pipeline automatizado no **GitHub Actions** para compilação e publicação do APK.

---

## 1. O que o app faz

- **Registro de compras**: cadastre itens comprados com nome, quantidade (suporta decimais, ex.: `1,5 kg`) e valor unitário em reais (R$), com cálculo automático do total do item.
- **Tipos de compra**:
  - `Mensal`: a compra grande do mês.
  - `Avulsa`: compras menores feitas ao longo do mês quando algum item acaba.
- **Histórico detalhado**:
  - Acompanhe quanto gastou em cada mês.
  - Separação clara entre gastos mensais e avulsos.
  - Comparação automática com o mês anterior (se gastou a mais ou a menos, e o valor da diferença).
  - Consulta aos itens de cada compra com opção de edição e exclusão.
- **Sugestão para a próxima compra**:
  - Calcula automaticamente a quantidade sugerida somando o que foi comprado no mês anterior (compra mensal + compras avulsas).
  - Usa o valor unitário da última compra do item para estimar o valor total.
  - A lista gerada é totalmente editável (permite ajustar quantidades ou remover produtos) e permite gerar uma nova compra em 1 clique.
- **100% Offline e Seguro**:
  - Todos os dados ficam salvos localmente no aparelho (`localStorage`).
  - Não requer login nem conexão com a internet.
  - Backup completo em arquivo JSON (exportação e importação).

---

## 2. Regra de Sugestão e Exemplo Validado

Para cada produto, a quantidade sugerida para a compra do próximo mês é a **soma de todas as quantidades compradas no mês anterior** (compra mensal + avulsas daquele mês):

$$\text{Qtd. Sugerida} = \sum \text{Qtd. Mensal} + \sum \text{Qtd. Avulsa}$$

### Exemplo prático:
- No mês anterior:
  - Compra mensal: **10 Arroz** e **5 Feijão**.
  - Compra avulsa: **5 Feijão**.
- Sugestão para o próximo mês:
  - **10 Arroz**
  - **10 Feijão** (5 da compra mensal + 5 da avulsa).
- Preço de referência: o valor unitário da última compra realizada de cada item. Se o mês imediatamente anterior não tiver registros, o app utiliza o mês com compras mais recente.

Esse cálculo é coberto por testes unitários automatizados em `tests/sugestao.test.js`.

---

## 3. Estrutura do Projeto

```text
├── .github/workflows/
│   └── build-apk.yml           # CI/CD: compilação e release do APK no GitHub
├── android/                    # Projeto nativo Android (Capacitor)
├── www/                        # Código web do app
│   ├── index.html              # Estrutura e navegação principal
│   ├── css/
│   │   └── styles.css          # Estilos mobile-first, tema verde, acessível
│   ├── img/                    # Ícones do app (64px, 192px, 512px)
│   └── js/
│       ├── utils.js            # Formatadores pt-BR (R$, datas, quantidades)
│       ├── storage.js          # Persistência local (CRUD e backup JSON)
│       ├── sugestao.js         # Lógica de cálculo, resumo e sugestões
│       ├── ui.js               # Componentes de interface (toasts, modais, cabeçalhos)
│       ├── screens/            # Telas do app
│       │   ├── inicio.js       # Resumo do mês atual e últimas compras
│       │   ├── compra.js       # Cadastro e edição de compras e itens (com autocomplete)
│       │   ├── historico.js    # Meses, comparação e detalhes
│       │   ├── sugestao.js     # Lista sugerida editável e estimativa de total
│       │   └── config.js       # Backup, exportação/importação e reset
│       └── app.js              # Roteamento e ciclo de vida
├── tests/
│   └── sugestao.test.js        # Testes unitários da lógica de negócios
├── capacitor.config.json       # Configuração do Capacitor (appId: com.luiz5644.despensaplus)
├── package.json
└── README.md
```

---

## 4. Como testar no navegador

Você pode testar e navegar pelo app diretamente no computador ou no navegador do celular:

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Execute o servidor de desenvolvimento:
   ```bash
   npm run serve
   ```

3. Abra o navegador no endereço:
   ```
   http://localhost:5173
   ```
   *(Ou abra diretamente o arquivo `www/index.html` em qualquer navegador)*

4. Para rodar a suíte de testes unitários:
   ```bash
   npm test
   ```

---

## 5. Como gerar o APK via GitHub Actions

O repositório possui uma GitHub Action configurada em `.github/workflows/build-apk.yml` que compila o APK de forma 100% automatizada e o publica na aba **Releases**.

### Passo a passo para gerar uma nova versão:

1. Crie e envie uma tag de versão (ex.: `v1.0.0`):
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

2. No GitHub, acesse a aba **Actions** e acompanhe o workflow **Build e Publicar APK Android**.
3. O workflow irá:
   - Configurar o ambiente com **Node 20** e **Java 17**.
   - Executar os testes unitários.
   - Sincronizar os assets web com o projeto Android (`npx cap sync android`).
   - Compilar o APK não assinado instalável (`./gradlew assembleDebug`).
   - Disponibilizar o arquivo `despensaPlus.apk` como **Artifact** da execução e anexá-lo automaticamente ao **Release** correspondente à tag.
4. Quando a execução terminar, acesse a aba **Releases** do repositório no GitHub e faça o download do arquivo **`despensaPlus.apk`**.

> **Dica:** Você também pode gerar o APK manualmente a qualquer momento indo na aba **Actions** > selecionar **Build e Publicar APK Android** > clicar em **Run workflow**.

---

## 6. Como instalar o APK no celular Android

1. Baixe o arquivo `despensaPlus.apk` no seu celular Android (via download direto do GitHub Releases, WhatsApp, Drive, etc.).
2. Abra o arquivo baixado no celular.
3. Se o sistema exibir a mensagem *"Para sua segurança, seu smartphone não tem permissão para instalar apps desconhecidos desta fonte"*:
   - Toque em **Configurações**.
   - Ative a opção **Permitir desta fonte** (Fontes desconhecidas).
   - Volte e toque em **Instalar**.
4. Toque em **Abrir** para iniciar o **despensaPlus**.
