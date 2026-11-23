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
- **Sobras do mês**:
  - Registre o que ainda tem em casa (produto + quantidade, sem preço) para não comprar de novo sem necessidade.
  - A tela **Sobras** é aberta pelo card do Início ou pelo atalho da Sugestão; não ocupa um item extra na barra inferior.
  - Sobras ativas podem ter a quantidade editada ou ser excluídas. Se o produto já tiver sobra ativa, a nova quantidade é **somada**, com aviso claro na tela.
  - Ao salvar uma nova **compra mensal**, as sobras ativas são arquivadas no mês da compra e aparecem no Histórico em **“Sobras daquele mês”**.
- **Sugestão para a próxima compra**:
  - Calcula automaticamente a quantidade sugerida somando o que foi comprado no mês anterior (compra mensal + compras avulsas) e **descontando as sobras ativas**.
  - Mostra a conta de cada item (`Comprou 10 | Sobrou 3 | Sugerido 7`) e separa em **“Já tem em casa”** os itens que a sobra cobre por completo, fora do total estimado.
  - Usa o valor unitário da última compra do item para estimar o valor total apenas das quantidades sugeridas.
  - A lista gerada é totalmente editável (permite ajustar quantidades, remover produtos ou adicionar manualmente um item de “Já tem em casa”) e permite gerar uma nova compra em 1 clique.
- **Teclado no Android**:
  - Ao abrir o teclado, a barra de navegação e a barra fixa de salvar são escondidas, liberando espaço para os campos.
  - O campo focado é centralizado na tela e a lista de autocomplete permanece visível.
  - Enquanto o teclado está aberto, um botão **“Salvar compra”** aparece dentro do formulário.
  - Ao fechar o teclado, as barras voltam com uma transição curta, sem salto de layout.
- **100% Offline e Seguro**:
  - Todos os dados ficam salvos localmente no aparelho (`localStorage`).
  - Não requer login nem conexão com a internet.
  - Backup completo em arquivo JSON (exportação e importação), incluindo as sobras. Backups antigos sem o campo `sobras` continuam compatíveis.

---

## 2. Regra de Sugestão e Exemplos Validados

Para cada produto, a quantidade sugerida para a compra do próximo mês é a **soma de todas as quantidades compradas no mês anterior** (compra mensal + avulsas daquele mês) **menos as sobras ativas**:

$$\text{Qtd. Sugerida} = \max\left(0,\ \sum \text{Qtd. Mensal} + \sum \text{Qtd. Avulsa} - \text{Sobra ativa}\right)$$

- Se o resultado for **maior que zero**, o item entra na lista sugerida e no total estimado.
- Se o resultado for **zero ou negativo**, o item vai para **“Já tem em casa”**, não entra no total e pode ser adicionado manualmente à lista.
- O preço de referência é o valor unitário da última compra de cada item. Se o mês imediatamente anterior não tiver registros, o app utiliza o mês com compras mais recente.

### Exemplos práticos:
1. **Sem sobras** — mês anterior: 10 Arroz e 5 Feijão (mensal) + 5 Feijão (avulsa).
   - Sugestão: **10 Arroz** e **10 Feijão**.
2. **Sobra de 3 Arroz** — mesma base do exemplo 1.
   - Sugestão: **7 Arroz** (`10 − 3`) e **10 Feijão**.
3. **Sobra de 10 Feijão** — mesma base do exemplo 1.
   - Feijão vai para **“Já tem em casa”** (`10 − 10 = 0`), fica fora do total estimado, com opção de adicionar manualmente.
4. **Ciclo mensal** — ao registrar a nova compra mensal, as sobras ativas são arquivadas. A sugestão seguinte usa o novo mês como base e **não desconta a sobra arquivada outra vez**.

Esses cálculos e o ciclo de arquivamento são cobertos por testes unitários automatizados em `tests/sugestao.test.js` e `tests/sobras.test.js`.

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
│       ├── teclado.js          # Detecção do teclado virtual e ajuste das barras fixas
│       ├── screens/            # Telas do app
│       │   ├── inicio.js       # Resumo do mês atual, últimas compras e atalho de sobras
│       │   ├── compra.js       # Cadastro e edição de compras e itens (com autocomplete)
│       │   ├── historico.js    # Meses, comparação, detalhes e sobras arquivadas
│       │   ├── sugestao.js     # Lista sugerida, conta por item e "Já tem em casa"
│       │   ├── sobras.js       # Registro, edição e exclusão das sobras do mês
│       │   └── config.js       # Backup, exportação/importação e reset
│       └── app.js              # Roteamento e ciclo de vida
├── tests/
│   ├── sugestao.test.js        # Testes da lógica de negócios e sugestão
│   ├── sobras.test.js          # Testes de sobras, arquivamento e backup
│   └── teclado.test.js         # Testes do controlador de teclado, CSS e manifesto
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

4. Para rodar a suíte de testes unitários (sugestão, sobras, backup e teclado):
   ```bash
   npm test
   ```

---

## 5. Como gerar o APK via GitHub Actions

O repositório possui uma GitHub Action configurada em `.github/workflows/build-apk.yml` que compila o APK de forma 100% automatizada e o publica na aba **Releases**.

> **Versão atual:** `1.0.1` (`versionCode 2` no Android). Esta versão adiciona as sobras do mês e o ajuste das barras fixas com o teclado aberto.

### Passo a passo para gerar uma nova versão:

1. Envie o código para o `main` e crie/envie a tag da versão:
   ```bash
   git add .
   git commit -m "feat: sobras do mês e ajuste do teclado"
   git push origin main
   git tag v1.0.1
   git push origin v1.0.1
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
