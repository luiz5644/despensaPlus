# despensaPlus 🛒📦

App mobile para controle de compras de supermercado e despensa, desenvolvido com **HTML, CSS e JavaScript puro** (sem frameworks pesados), pensado para celular, empacotado para Android via **Capacitor** e com pipeline automatizado no **GitHub Actions** para compilação e publicação do APK.

---

## 1. O que o app faz

- **Cadastro de itens por foto da nota fiscal**:
  - Fotografe o cupom fiscal diretamente na tela "Nova compra" usando `@capacitor/camera` (com fallback no navegador).
  - A imagem é otimizada no próprio dispositivo (lado maior de até **2200px**, JPEG ~0,8) e processada por uma função intermediária na Cloudflare com modelo multimodal de visão da **NVIDIA API**.
  - **Tela de revisão obrigatória**: confira os itens antes de salvar, com vinculação automática a produtos do app, detecção de unidades (`un`, `kg`, `g`, `l`, `ml`, `pct`, `cx`) e alerta amarelo caso a soma dos itens divirja do total impresso no cupom.
  - **Dicionário inteligente de apelidos**: o app aprende as abreviações do cupom (ex.: `ARR TP1 5KG -> Arroz 5kg`) e liga automaticamente nas próximas compras.
- **Leitura de etiqueta de preço de gôndola (Novo na v1.2.0)**:
  - Na tela "Nova compra", o botão **“Fotografar etiqueta”** fica ao lado do botão da nota fiscal.
  - A etiqueta é otimizada para até **1600px** no lado maior e enviada ao Worker, que devolve nome, marca, embalagem, preço, preço promocional, unidade, código de barras e data.
  - Antes de salvar, um modal permite revisar e editar **nome, preço, quantidade (padrão 1) e unidade**. Nada é adicionado à compra sem tocar em **“Adicionar à compra”**.
  - O botão **“Adicionar e ler outra etiqueta”** permite ler várias gôndolas em sequência.
  - Se a leitura falhar, faltar internet ou o Worker não estiver configurado, o mesmo modal abre com os campos vazios e um motivo curto. O cadastro manual nunca é bloqueado.
  - O código de barras é validado (EAN-8, EAN-13 e GTIN-14). Leituras seguintes do mesmo produto são vinculadas pelo EAN ou pelo nome já cadastrado.
  - Um aviso discreto aparece quando o preço lido está muito diferente do último preço pago pelo produto.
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
  - Não requer login nem banco de dados na nuvem. A leitura por foto é opcional e usa somente o Worker que você configurar.
  - Backup completo em arquivo JSON (exportação e importação), incluindo compras, sobras, apelidos e o EAN opcional dos produtos. Backups antigos continuam 100% compatíveis.
  - A URL e o token do Worker ficam em uma chave separada e **não entram no backup**.

---

## 2. Leitura por Foto (nota fiscal e etiqueta) & Cloudflare Worker

A leitura de nota fiscal e de etiqueta de gôndola é intermediada por um Cloudflare Worker leve e gratuito localizado na pasta `/worker`.

### Como funciona a segurança:
- **Nenhuma chave secreta fica no app**: a `NVIDIA_API_KEY` fica armazenada exclusivamente nos Secrets da Cloudflare.
- A **URL e o token do Worker são informados pelo usuário na tela Configurações**. Eles ficam em uma chave própria do `localStorage`, separada dos dados do app, e **não entram no backup JSON**.
- O arquivo `www/js/ocr-config.js` começa com os valores vazios. Não há URL nem token fixos no APK ou no repositório.
- O app envia apenas a imagem reduzida e o token no cabeçalho `X-App-Token`. A imagem nunca é salva em disco nem gravada em logs no servidor.

### Rotas do Worker:
| Rota | Método | Função |
| --- | --- | --- |
| `/health` | `GET` | Confirma que o Worker está no ar, o token é válido e se a `NVIDIA_API_KEY` está configurada. |
| `/api/ocr-nota` | `POST` | Lê o cupom fiscal e devolve os itens normalizados. |
| `/api/ocr-etiqueta` | `POST` | Lê a etiqueta de gôndola e devolve nome, preço, unidade, EAN, data etc. |

### Seleção de modelo:
- O Worker consulta `GET https://integrate.api.nvidia.com/v1/models` e escolhe o modelo de visão/OCR mais capaz disponível na conta.
- `NVIDIA_MODEL` pode ser `auto` (padrão) ou um modelo específico.
- Em caso de erro 4xx/5xx, timeout ou JSON inválido, o Worker tenta **uma vez** o modelo reserva definido em `NVIDIA_MODEL_FALLBACK`.
- A reserva padrão é `meta/llama-3.2-11b-vision-instruct`.

### Passo a passo para publicar o Cloudflare Worker (Plano Gratuito):

1. **Crie sua conta na Cloudflare e instale o Wrangler**:
   - Crie uma conta gratuita em [cloudflare.com](https://cloudflare.com) se ainda não tiver.
   - No terminal, instale o utilitário oficial:
     ```bash
     npm install -g wrangler
     ```
   - Faça login na sua conta:
     ```bash
     wrangler login
     ```

2. **Obtenha a chave gratuita da NVIDIA**:
   - Acesse o catálogo da [build.nvidia.com](https://build.nvidia.com).
   - Gere uma API Key gratuita (ela inicia com `nvapi-...`).

3. **Configure os Secrets no Worker**:
   - Entre na pasta `/worker` do projeto:
     ```bash
     cd worker
     ```
   - Defina a chave da NVIDIA:
     ```bash
     wrangler secret put NVIDIA_API_KEY
     # Cole sua chave da NVIDIA quando solicitado
     ```
   - Defina o token do aplicativo (crie uma senha/token de sua preferência):
     ```bash
     wrangler secret put APP_TOKEN
     # Digite o token escolhido (ex: meu-token-secreto-123)
     ```
   - O Worker **não possui token padrão**. Se `APP_TOKEN` não estiver configurado, as rotas respondem erro 500.

4. **Faça o deploy do Worker**:
   ```bash
   wrangler deploy
   ```
   O Wrangler exibirá a URL publicada do seu Worker, por exemplo:
   `https://despensaplus-ocr.<seu-subdominio>.workers.dev`

5. **Configure no aplicativo**:
   - Abra o app e vá em **Ajustes → Leitura por foto (OCR)**.
   - Informe a **URL base** do Worker, sem `/api/ocr-nota`:
     ```
     https://despensaplus-ocr.<seu-subdominio>.workers.dev
     ```
   - Informe o mesmo token salvo em `APP_TOKEN`.
   - Toque em **Testar conexão**. O app chama `GET <workerUrl>/health`.
   - Se aparecer “Conexão funcionando”, toque em **Salvar configuração**.
   - Pronto! Os botões **“Fotografar nota fiscal”** e **“Fotografar etiqueta”** na tela “Nova compra” já estarão conectados.

6. **Teste o Worker pelo terminal (opcional)**:
   ```bash
   curl -i https://despensaplus-ocr.<seu-subdominio>.workers.dev/health \
     -H "X-App-Token: SEU_TOKEN"
   ```
   Resposta esperada:
   ```json
   {
     "ok": true,
     "servico": "despensaPlus-ocr",
     "versao": "1.2.1",
     "nvidia_configurada": true,
     "modelo_principal": "auto",
     "modelo_reserva": "meta/llama-3.2-11b-vision-instruct"
   }
   ```
   Para testar uma etiqueta de verdade, envie a imagem em base64.

   **Linux/macOS (bash):**
   ```bash
   curl -i -X POST https://despensaplus-ocr.<seu-subdominio>.workers.dev/api/ocr-etiqueta \
     -H "Content-Type: application/json" \
     -H "X-App-Token: SEU_TOKEN" \
     -d "{\"imagemBase64\":\"$(base64 -w0 etiqueta.jpg)\",\"mimeType\":\"image/jpeg\"}"
   ```

   **Windows (PowerShell):**
   ```powershell
   $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("etiqueta.jpg"))
   $corpo = @{ imagemBase64 = $b64; mimeType = "image/jpeg" } | ConvertTo-Json -Compress
   Invoke-RestMethod -Method Post `
     -Uri "https://despensaplus-ocr.<seu-subdominio>.workers.dev/api/ocr-etiqueta" `
     -Headers @{ "X-App-Token" = "SEU_TOKEN" } `
     -ContentType "application/json" `
     -Body $corpo
   ```

> O cadastro manual continua funcionando sem Worker, sem internet e sem token configurado.

---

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

Esses cálculos são cobertos por **37 testes automatizados** em `tests/`, incluindo leitura de nota, etiqueta de gôndola, EAN e configuração do Worker.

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
│       │   ├── compra.js       # Formulário manual, foto da nota e foto da etiqueta
│       │   ├── revisao-nota.js # Conferência obrigatória de cupom, vínculos e alertas
│       │   ├── historico.js    # Meses, comparação, detalhes e sobras arquivadas
│       │   ├── sugestao.js     # Lista sugerida, conta por item e "Já tem em casa"
│       │   ├── sobras.js       # Registro, edição e exclusão das sobras do mês
│       │   └── config.js       # OCR (URL/token/teste), backup, exportação/importação e reset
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

> **Versão atual:** `1.2.1` (`versionCode 6` no Android). Esta versão repete a publicação da `v1.2.0`, cujo workflow foi cancelado durante a compilação do APK, e inclui a leitura de etiqueta de gôndola, a configuração do Worker pelo próprio app (URL e token fora do backup) e a correção da leitura de nota fiscal.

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
