# despensaPlus 🛒📦

App mobile para controle de compras de supermercado e despensa, desenvolvido com **HTML, CSS e JavaScript puro** (sem frameworks pesados), pensado para celular, empacotado para Android via **Capacitor** e com pipeline automatizado no **GitHub Actions** para compilação e publicação do APK.

---

## 1. O que o app faz

- **Compra rápida**:
  - Adicione produtos por voz na tela Nova compra. Diga, por exemplo, “leite dois por cinco reais e cinquenta centavos”.
  - Use os atalhos de produtos frequentes ou digite com quantidade inicial 1 e preço sugerido pelo histórico.
  - Use “desfazer último” ou o botão correspondente para remover a última inclusão rápida.
- **Painel de economia (Novo na v1.1.0)**:
  - Estimativa local e realista de quanto você pode economizar no próximo mês seguindo a lista sugerida e aproveitando os melhores preços históricos.
  - Composição detalhada: economia por sobras, economia por menor preço já pago e alertas de produtos mais caros em compras avulsas.
  - Visualização no card do Início, por item na tela Sugestão e no Histórico mensal.
- **Registro de compras manual**: cadastre itens comprados com nome, quantidade (suporta decimais, ex.: `1,5 kg`) e valor unitário em reais (R$), com cálculo automático do total do item e autocomplete.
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
  - Mostra a conta de cada item (`Comprou 10 | Sobrou 3 | Sugerido 7 | Menor preço R$ 4,90`) e separa em **“Já tem em casa”** os itens que a sobra cobre por completo, fora do total estimado.
  - Usa o valor unitário da última compra do item para estimar o valor total apenas das quantidades sugeridas.
  - A lista gerada é totalmente editável (permite ajustar quantidades, remover produtos ou adicionar manualmente um item de “Já tem em casa”) e permite gerar uma nova compra em 1 clique.
- **Teclado no Android**:
  - Ao abrir o teclado, a barra de navegação e a barra fixa de salvar são escondidas, liberando espaço para os campos.
  - O campo focado é centralizado na tela e a lista de autocomplete permanece visível.
  - Enquanto o teclado está aberto, um botão **“Salvar compra”** aparece dentro do formulário.
  - Ao fechar o teclado, as barras voltam com uma transição curta, sem salto de layout.
- **Offline por padrão e seguro**:
  - O cadastro manual e todos os dados ficam salvos localmente no aparelho (`localStorage`).
  - Não requer login nem banco de dados na nuvem. A voz depende do serviço de reconhecimento do aparelho.
  - Backup completo em arquivo JSON (exportação e importação), incluindo compras, sobras, apelidos e o EAN opcional dos produtos. Backups antigos continuam 100% compatíveis.

---

## 2. Entrada por voz

Toque em **Falar produtos** e autorize o microfone. Fale um produto por vez, com quantidade e preço unitário. A escuta retoma entre frases e pode ser encerrada pelo botão ou pelo comando “parar de ouvir”.

O app prefere o reconhecimento local do Android quando disponível. O serviço de fala do aparelho pode exigir internet. Produtos sem preço conhecido ficam no formulário para preenchimento. Confira os preços anteriores sugeridos antes de salvar a compra.

## 3. Painel de Economia

O app calcula estimativas de economia locais, sempre rotuladas como **"estimativa"**, sem prometer valores:

1. **Economia por sobras**: quando o que sobrou em casa reduz a compra do mês seguinte:
   $$\text{Economia por sobras} = \sum (\text{quantidade que deixou de ser sugerida} \times \text{último valor unitário})$$
2. **Economia por preço histórico**: para cada item da sugestão, calcula o potencial caso você encontre o produto pelo menor valor já pago:
   $$\text{Economia por preço} = \sum (\text{quantidade sugerida} \times (\text{último preço} - \text{menor preço}))$$
3. **Alerta de compras avulsas**: o app monitora a média de preços entre compras mensais e compras avulsas e avisa quais produtos costumam sair mais caros se comprados avulsos durante o mês.
4. **Total estimado**:
   $$\text{Total Potencial} = \text{Economia por sobras} + \text{Economia por preço}$$
   Toque no card de economia no Início ou no rodapé da Sugestão para ver a composição detalhada item a item.

---

## 4. Regra de Sugestão e Exemplos Validados

Para cada produto, a quantidade sugerida para a compra do próximo mês é a **soma de todas as quantidades compradas no mês anterior** (compra mensal + avulsas daquele mês) **menos as sobras ativas**:

$$\text{Qtd. Sugerida} = \max\left(0,\ \sum \text{Qtd. Mensal} + \sum \text{Qtd. Avulsa} - \text{Sobra ativa}\right)$$

### Exemplos práticos:
1. **Sem sobras** — mês anterior: 10 Arroz e 5 Feijão (mensal) + 5 Feijão (avulsa).
   - Sugestão: **10 Arroz** e **10 Feijão**.
2. **Sobra de 3 Arroz** — mesma base do exemplo 1:
   - Sugestão: **7 Arroz** (`10 − 3`) e **10 Feijão**.
   - Economia por sobras: $3 \times \text{R\$} 5{,}00 = \text{R\$} 15{,}00$.
   - Se o menor preço histórico foi R$ 4,50: economia por preço sobre as 7 sugeridas = $7 \times (5{,}00 - 4{,}50) = \text{R\$} 3{,}50$.
   - Potencial total de economia: **R$ 18,50**.
3. **Sobra de 10 Feijão** — mesma base do exemplo 1:
   - Feijão vai para **“Já tem em casa”** (`10 − 10 = 0`), fica fora do total estimado, com opção de adicionar manualmente.
4. **Ciclo mensal**: ao registrar nova compra mensal, as sobras ativas são arquivadas para não serem descontadas duas vezes.

Os testes automatizados em tests/ cobrem cálculos, histórico e módulos de versões anteriores.

---

## 5. Estrutura do Projeto

```text
├── .github/workflows/
│   └── build-apk.yml           # CI/CD: compilação e release do APK no GitHub
├── android/                    # Projeto nativo Android (Capacitor)
├── worker/                     # Cloudflare Worker para leitura de nota e etiqueta
│   ├── wrangler.toml           # Configuração, modelo principal e modelo reserva
│   └── index.js                # Rotas /health, /api/ocr-nota e /api/ocr-etiqueta
├── www/                        # Código web do app
│   ├── index.html              # Estrutura e navegação principal
│   ├── css/
│   │   └── styles.css          # Estilos mobile-first, tema verde, revisão e economia
│   ├── img/                    # Ícones do app (64px, 192px, 512px)
│   └── js/
│       ├── utils.js            # Formatadores pt-BR (R$, datas, quantidades)
│       ├── storage.js          # Persistência local, apelidos e backup JSON
│       ├── sugestao.js         # Lógica de cálculo, resumo, unidades e sugestões
│       ├── economia.js         # Cálculos de economia e modal de composição
│       ├── ocr-config.js       # URL e token do Worker salvos no aparelho (fora do backup)
│       ├── ocr.js              # Captura, permissões e redimensionamento de fotos
│       ├── etiqueta.js         # Parse de preço, EAN, normalização e vínculo da etiqueta
│       ├── ui.js               # Componentes de interface (toasts, modais, cabeçalhos)
│       ├── teclado.js          # Detecção do teclado virtual e ajuste das barras fixas
│       ├── screens/            # Telas do app
│       │   ├── inicio.js       # Resumo do mês, últimas compras, sobras e card economia
│       │   ├── compra.js       # Formulário manual, voz e atalhos
│       │   ├── revisao-nota.js # Conferência obrigatória de cupom, vínculos e alertas
│       │   ├── historico.js    # Meses, comparação, detalhes e sobras arquivadas
│       │   ├── sugestao.js     # Lista sugerida, conta por item e "Já tem em casa"
│       │   ├── sobras.js       # Registro, edição e exclusão das sobras do mês
│       │   └── config.js       # Backup, exportação/importação e reset
│       └── app.js              # Roteamento e ciclo de vida
├── tests/
│   ├── sugestao.test.js        # Testes da lógica de negócios e sugestão
│   ├── sobras.test.js          # Testes de sobras, arquivamento e backup
│   ├── teclado.test.js         # Testes do controlador de teclado e CSS
│   ├── nota-apelidos.test.js   # Testes de leitura de nota, apelidos e divergência
│   ├── etiqueta.test.js        # Testes de preço pt-BR, EAN, normalização e vínculo
│   ├── ocr-config.test.js      # Testes da configuração do Worker fora do backup
│   ├── worker.test.js          # Testes estáticos das rotas e do fallback do Worker
│   ├── economia.test.js        # Testes de economia por sobras e menor preço
│   └── seguranca-chaves.test.js# Testes de integridade de backup e segurança de chaves
├── capacitor.config.json       # Configuração do Capacitor (appId: com.luiz5644.despensaplus)
├── package.json
└── README.md
```

---

## 6. Como testar no navegador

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

4. Para rodar a suíte completa de testes unitários:
   ```bash
   npm test
   ```

---

## 7. Como gerar o APK via GitHub Actions

O repositório possui uma GitHub Action configurada em `.github/workflows/build-apk.yml` que compila o APK de forma 100% automatizada e o publica na aba **Releases**.

> **Versão atual:** `1.3.1` (`versionCode 8` no Android). Inclui prévia editável da voz, alternativas de transcrição e confirmação antes de adicionar.

### Passo a passo para gerar uma nova versão:

1. Envie o código para a branch `main` e crie/envie a tag da versão:
   ```bash
   git add .
   git commit -m "fix: republica APK da v1.2.0 como v1.2.1"
   git push origin main
   git tag v1.2.1
   git push origin v1.2.1
   ```

2. No GitHub, acesse a aba **Actions** e acompanhe o workflow **Build e Publicar APK Android**.
3. O workflow irá:
   - Configurar o ambiente com **Node 20** e **Java 17**.
   - Executar todos os testes automatizados (`npm test`).
   - Sincronizar os assets web com o projeto Android (`npx cap sync android`).
   - Compilar o APK não assinado instalável (`./gradlew assembleDebug`).
   - Disponibilizar o arquivo `despensaPlus.apk` como **Artifact** da execução e anexá-lo automaticamente ao **Release** correspondente à tag.
4. Quando a execução terminar, acesse a aba **Releases** do repositório no GitHub e faça o download do arquivo **`despensaPlus.apk`**.

---

## 8. Como instalar o APK no celular Android

1. Baixe o arquivo `despensaPlus.apk` no seu celular Android (via download direto do GitHub Releases, WhatsApp, Drive, etc.).
2. Abra o arquivo baixado no celular.
3. Se o sistema exibir a mensagem *"Para sua segurança, seu smartphone não tem permissão para instalar apps desconhecidos desta fonte"*:
   - Toque em **Configurações**.
   - Ative a opção **Permitir desta fonte** (Fontes desconhecidas).
   - Volte e toque em **Instalar**.
4. Toque em **Abrir** para iniciar o **despensaPlus**.
