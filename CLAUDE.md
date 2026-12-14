# Funny Games — instruções para o Claude

Site de jogos para as aulas de inglês da Teacher Clara: https://create-your-character.pages.dev
Duas pessoas mexem neste projeto, cada uma no seu computador: o **Gustavo** e a **Clara**
(a professora, que não é programadora). Os dois usam a mesma conta do GitHub (`gusttavvin`).

## Como falar e escrever

- Converse em **português**, simples e direto; com a Clara, evite jargão e explique o que
  vai fazer antes de fazer.
- Todo texto que aparece no site fica em **inglês** (é para aula de inglês): botões,
  frases, palavras dos jogos.
- Mensagens de commit em inglês: um título que diga o que mudou para quem usa o site, e um
  corpo curto dizendo por quê.

## Publicar = mudar o site dos alunos

- Todo push na `main` é publicado sozinho pelo Cloudflare Pages em 1–2 minutos.
- **Só faça commit + push quando a pessoa pedir ou confirmar.**
- Antes de começar qualquer mudança: `git pull` (a outra pessoa pode ter publicado algo).
- Antes de publicar: `npm run build` sem erros e a mudança conferida no navegador.
- Antes do push: `gh auth switch --user gusttavvin` (a máquina pode ter outra conta ativa).
- Push recusado porque chegou coisa nova: `git pull --rebase` e tente de novo. Se houver
  conflito, explique antes de resolver. Nunca use `--force`.
- Depois do push, confira que a versão nova entrou no ar no site de verdade.
- Nunca apague arquivos, branches ou histórico sem perguntar.

## Rodar e conferir

```bash
npm install      # uma vez, ou quando o package.json mudar
npm run dev      # http://localhost:9090 (porta fixa)
npm run build    # confere os tipos e gera o site
```

- No app Claude Desktop, use o preview com a configuração `dev` de `.claude/launch.json`.
  Se a porta 9090 já estiver em uso, provavelmente é este mesmo projeto já rodando: abra
  http://localhost:9090 em vez de iniciar outro.
- Toda mudança visível deve ser conferida no navegador, e personagens em **2D e em 3D**.
  Mostre um print para a pessoa antes de publicar.
- Sem o arquivo `.env` o site roda em modo convidado (salva no navegador). O `.env` tem as
  chaves do Supabase, não vai para o GitHub e nunca deve ser mostrado ou commitado.

## Mapa do projeto

- Vite + React 19 + TypeScript, CSS puro em `src/styles/global.css`.
- 3D com three.js via @react-three/fiber e @react-three/drei. Backend: Supabase (`supabase/schema.sql`).
- `src/games.ts` — lista de jogos da página inicial.
- `src/pages/` — páginas: montar personagem, galeria, professora, jogo da memória
  (`MemoryGame`, palavras em `MemoryWords` e `src/games/memory/`) e roleta (`WheelGame`).
- Escolher pacote, tema ou quadro (memória, Quiz Board, Don't Say It!, Mystery Word): a lista
  lateral com busca é `components/PickList.tsx`; os desenhos de cada item ficam em
  `components/TileArt.tsx` e os sinais dos botões em `components/Icon.tsx` (desenhados no traço
  do site: nada de emoji em botão ou lista). O layout é `.memory-layout` no `global.css`.
- Só a conta de professora cria e altera conteúdo: `useCanMake()` em `lib/auth.tsx` esconde de
  aluno e de visitante tudo de criar/alterar (e a roleta). O que a professora cria fica guardado
  na conta dela (tabela `teacher_content`), e o navegador é só uma cópia: `lib/cloud.ts` mantém
  os dois iguais e `components/CloudSync.tsx` roda isso. Uma chave nova de conteúdo de professora
  precisa entrar em `KEYS` de `lib/cloud.ts`. No `npm run dev`, `?as=student`, `?as=guest` e
  `?as=teacher` mostram a página como cada um vê.
- **Wobble Run** (`/wobble-run`, `pages/WobbleRun.tsx`): corrida de obstáculos em 3D,
  eliminatória, contra robôs. O mundo e as regras estão em `src/games/wobble/sim.ts` (física
  própria, sem biblioteca), os mapas em `levels.ts` (oito, um sorteado por rodada: `POOLS`), os robôs em
  `bots.ts` e o desenho em `Scene.tsx`. O passe de roupas (estrelas, níveis, missões e a palavra
  depois de cada rodada) está em `pass.ts`, as roupas em 3D em `Outfit.tsx` e as telas em
  `PassUI.tsx`. No `npm run dev`, `?round=2&map=tiles` começa naquela rodada com aquele mapa e
  `?stars=60` abre com essas estrelas. Leia a seção dele no `TASKS.md` antes de mexer.
- `src/characters/<personagem>/` — monster, dragon, princess, superhero, fairy:
  - `config.ts`: linhas da folha (categorias), opções, cores e a frase em inglês.
  - `parts.tsx`: desenhos 2D em SVG, cada peça numa caixa 512×512. As do monstro são
    geradas a partir dos seis monstros que a Clara aprovou, pelos scripts em
    `art-source/approved/` (veja o README de lá); não edite à mão o que é gerado.
  - `<Nome>2D.tsx`: monta as camadas 2D (folha de 600×720 unidades).
  - `<Nome>3D.tsx`: o personagem em 3D.
- A fada em 3D é um modelo pronto: `public/models/fadinha.glb`, carregado por
  `src/components/Fadinha.tsx` (veja `docs/fadinha-glb.md`). Cada linha da folha comanda
  grupos do modelo em `Fairy3D.tsx`. O desenho 2D da fada segue o visual desse modelo.
- O monstro em 3D usa `public/models/monstrinho.glb` para as peças originais e a biblioteca
  de GLBs em `public/models/monster/` para as demais opções. A montagem e o encaixe ficam em
  `monster/Monster3D.tsx`; `Monster3DFallback.tsx` mantém a construção antiga somente para
  falhas de carregamento. Leia `docs/monster-model-library.md`. No 3D o monstro se monta
  sozinho: as peças não são arrastáveis (`movable3d.ts`).
- A princesa em 2D vem das camadas prontas em `art-source/princess/reference/v3/` (rosto,
  vestido, cabelo com coroa, olhos e boca de cada boneca, 768×1152, geradas por IA a partir
  das bonecas da Clara). `node art-source/princess/layers2d.cjs` (precisa de
  `npm i --no-save sharp@0.33.5`) amplia para a folha 1024×1536, sobe olhos, nariz e boca,
  põe o blush, separa as sobrancelhas, manda o cabelo abaixo do queixo para trás dos ombros
  (menos a trança), iguala a pele e pinta os quatro tons, gravando `public/princess/*.webp`
  com os nomes de sempre e as caixas em `pieces.json`. Os scripts antigos (`dolls.cjs`,
  `v2.cjs`, `cut.cjs`, `curly.cjs`) fazem a versão anterior e sobrescreveriam essas imagens.
- A princesa em 3D é uma **boneca modelada**, como o dragão, não as imagens infladas:
  `art-source/princess/doll/` (`npm run models:princess`, sem sharp) desenha cada peça com
  formas de verdade nos pixels da folha 1024×1536 — `head.mjs` (crânio torneado, pescoço,
  orelhas, nariz, blush), `face.mjs` (olhos com globo, íris, pupila, brilho, pálpebra, cílios e
  sobrancelha; bocas com lábios, dentes e língua), `dress.mjs` (colo, corpete, mangas bufantes,
  braços e mãos na saia, saias/cauda/pernas, frisos e joias) e `hair.mjs` (touca por marching
  cubes, mechas, trança, cachos em espiral, coque; tiara e brincos vêm com o cabelo), com as
  formas em `lib.mjs`. Grava `public/models/princess/<fileira>-<id>.glb` (`head.glb` é o único
  crânio), `princess/model-library.json` e `docs/princess-model-validation.json`.
  `Princess3D.tsx` só carrega, clona materiais, pinta o material `Skin` no tom escolhido, pisca
  os olhos (grupo `Eyes`) e põe as habilidades (`abilities3d.tsx`). O 2D não muda.
  Para conferir: `http://localhost:9090/princess-review-3d.html` (`?compare=1` põe o 2D ao lado
  do 3D; `?one=2&zoom=3&up=300` aproxima a sereia; `?view=90` gira; `?row=eyes` troca a fileira).
- Princesas 3D do **TRELLIS.2** (imagem → GLB com textura, no Hugging Face): os GLBs como vieram
  ficam em `art-source/princess/trellis/raw/` e `art-source/princess/trellis/prepare.mjs` os deixa
  prontos em `public/models/princess-trellis/` e `trellis-library.json`. Quando as peças escolhidas
  são exatamente as de uma princesa inteira de lá, `Princess3D.tsx` mostra ela no lugar da boneca;
  a pele é achada pela cor na textura (`inSkin`) e pintada no tom. Conferir com
  `princess-review-3d.html?parts=star,bun,sleepy,tongue&skins`. Veja a seção no `TASKS.md`.
- O histórico de cada rodada de pedidos, com o que deu errado e por quê, está no
  `TASKS.md`. Leia a seção do personagem antes de mexer nele.
- `src/components/Builder.tsx` e `Stage.tsx` — a folha, arrastar peças e mover/girar/
  redimensionar (`SizeRail`, `AdjustBar`). `Part3D.tsx` (`useDragPart`) faz o mesmo no 3D.
- `TASKS.md` — lista de pedidos da Clara e o que já foi feito. Atualize ao terminar algo.

## Como criar ou alterar um monstro 3D

Antes de modelar, leia `docs/monster-model-library.md`, a seção mais recente do monstro em
`TASKS.md`, `src/characters/monster/config.ts`, `layout.ts` e `Monster3D.tsx`. Confira também
o desenho aprovado em `art-source/approved/`. Uma imagem é referência visual, não um modelo
pronto: se não existe um GLB para aquela opção, ele precisa ser construído e validado.

### Contrato de cada modelo

- Entregue um `.glb` glTF 2.0 em `public/models/monster/<id>.glb`.
- Use metros, Y para cima, frente em +Z, base em Y=0 e centro em X/Z na origem.
- O grupo raiz é `<fileira>_<id>` (`body_egg`, `eyes_one`, `arms_claw` etc.). Dê nomes
  estáveis às submalhas e aos materiais de cada região visível.
- Use materiais PBR (`MeshStandardMaterial`). Cores podem ser fatores dos materiais; não
  crie dependências de arquivos externos. Não use Draco ou KTX2 sem antes preparar os
  carregadores do site.
- Não adicione rig ou animações. O movimento leve é feito no código.
- Um GLB da biblioteca representa uma peça ou um par, não um personagem completo. A altura
  de 1,20 m é a referência do personagem completo original.
- Procure manter cada arquivo abaixo de 2 MB. Evite polígonos que não mudam a silhueta.

### Qualidade da modelagem

- Siga a silhueta, as proporções e as cores do 2D aprovado. Profundidade é uma decisão 3D:
  confira sempre frente, três quartos, lado e costas.
- Não infle uma peça inteira com um raio único. Palma, dedos, tentáculos, pernas e pontas
  precisam de espessuras locais; um dedo fino não pode ficar grosso como a palma.
- Faça corpos como volumes fechados. Modele olhos como globos separados, assente cada olho
  individualmente na pele e mantenha pupila/íris ligeiramente acima do globo para não piscar.
- Faça boca pintada acompanhar a superfície do corpo; bico, dente e outras formas salientes
  mantêm volume próprio. Marcas, barriga e bochechas devem seguir a pele sem disputar a
  mesma profundidade.
- O GLB laranja contém somente `round`, `angry`, `tongue`, `fuzzy` e `paws` (as `paws` e os braços `fuzzy` dele não
  são mais usados: os do jogo vêm de `public/models/monster/paws.glb` e `fuzzy.glb`). Essas peças
  podem ser encaixadas em outros corpos, mas o arquivo não contém versões das outras opções.

### Gerar e integrar

O gerador oficial é `art-source/approved/model-library.mjs`. Com as dependências instaladas:

```bash
npm run models:monster
```

Ele recria os GLBs procedurais, `src/characters/monster/model-library.json` (grupos, caixas e
superfícies frontais) e `docs/monster-model-validation.json`. Ao adicionar um ID, mantenha o
mesmo ID de `config.ts`, inclua-o no gerador/catálogo e faça `Monster3D.tsx` carregá-lo pela
fileira correta. Não altere o GLB original nem o cache retornado por `useGLTF`: cada instância
visível precisa clonar seus materiais e qualquer geometria que for deformada, liberando
somente os recursos que ela própria criou.

Mantenha o fallback por fileira: se um GLB falhar, apenas aquela peça usa
`Monster3DFallback.tsx`; o restante do personagem deve continuar em 3D. Não use o fallback
como padrão nem como referência de qualidade.

### O que não pode quebrar

- Não mude o 2D, os IDs, as frases ou o formato dos personagens salvos sem pedido explícito.
- Escolher um corpo não pode escolher automaticamente olhos, boca, braços ou pernas.
- Peças do mesmo ID precisam continuar funcionando em todos os quatro corpos.
- Não guarde medições de objetos Three.js em estado React e não compartilhe materiais
  mutáveis entre personagens.

### Verificação obrigatória

1. Rode `npm run models:monster` quando o gerador ou um modelo procedural mudar e exija zero
   erros e zero avisos no relatório glTF.
2. Rode `npm run dev` e abra `http://localhost:9090/monster-review.html`.
3. Compare 2D e 3D. Para a fileira alterada, teste as quatro opções sobre os quatro corpos,
   de frente, três quartos, lado e costas. Use `Check model instances`: coordenadas inválidas
   e materiais compartilhados devem ficar em zero.
4. Simule a falha do novo arquivo e confirme o fallback isolado; restaure o arquivo depois.
5. No jogo real, escolha as peças, alterne 2D/3D, salve como convidado e reabra o personagem.
   Confira a frase e o console do navegador.
6. Rode `npm run build`. Registre no `TASKS.md` o que mudou, os testes e limitações reais,
   como quantidade de triângulos, ausência de LOD ou desempenho móvel ainda não medido.
7. Mostre imagens para aprovação. Só faça commit e push depois da confirmação explícita.

## Cuidados que já custaram caro

- No 2D, a posição das peças usa as propriedades CSS `translate`, `scale` e `rotate`; a
  propriedade `transform` é da animação `pop` e não deve ser usada nas peças.
- No 3D, nunca guarde medidas de peças animadas em estado do React (gera loop e página em
  branco); escreva direto no objeto, como `Part3D` faz.
- Nuvens de brilho (`<Sparkles>`) precisam de `raycast={() => null}`, senão roubam o
  toque de outras peças.
- Arrastar no 3D move a peça só para cima/baixo/lados sobre o personagem, nunca para frente
  ou para trás: senão a peça sai do corpo quando o modelo gira.
- Uma peça que vem em par (braços, olhos, asas) é desenhada uma vez e espelhada.
