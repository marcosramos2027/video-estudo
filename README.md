# Estudo em Vídeo

Acesse: https://marcosramos2027.github.io/video-estudo/


Plataforma pessoal para estudar com vídeos do YouTube, todos organizados em um só lugar.
Sem login, sem servidor: o app guarda só os links no seu navegador (localStorage).

## Arquivos

| Arquivo | O que faz |
|---|---|
| `index.html` | Estrutura da página (cabeçalho, campo de link, grade, player e confirmação) |
| `estilos.css` | Visual: cores do modo claro e escuro, grade responsiva, cards 16:9 |
| `app.js` | Lógica: ler o link, buscar título, desenhar cards, player, arrastar e soltar, salvar |

## Como abrir

O player do YouTube só funciona quando a página é aberta por um endereço `http://` ou `https://`.
Aberto com duplo clique (`file://`), a lista, as capas e os títulos funcionam, mas o YouTube
costuma recusar tocar o vídeo incorporado (nesse caso use o link "Abrir no YouTube" do player).

**Opção 1: no seu computador (precisa do Python instalado)**

```bash
cd estudo-em-video
python -m http.server 8000
```

Depois abra `http://localhost:8000` no navegador.

**Opção 2: publicar de graça na internet (funciona no celular também)**

- Netlify Drop: entre em https://app.netlify.com/drop e arraste a pasta `estudo-em-video`.
- GitHub Pages: suba os 3 arquivos para um repositório e ative Pages nas configurações.

Atenção: a lista fica salva no navegador e endereço em que você usa o app. Celular e computador
têm listas separadas, e trocar de endereço (ex.: do localhost para o Netlify) começa uma lista nova.

## Como usar

1. Cole o link no campo do topo e clique em **Adicionar** (ou tecle Enter).
2. A capa oficial e o título aparecem sozinhos no card.
3. Clique na capa para assistir. No player há **Anterior** / **Próximo** para seguir a fila.
4. Para reordenar: no computador, arraste o card; no celular, segure e arraste pelo ícone ⠿.
   Pelo teclado, foque o ícone ⠿ e use as setas.
5. Para remover, clique na lixeira e confirme.
6. **Categorias:** clique em **+ Nova categoria** para criar uma (ex.: Matemática). Os botões de categoria
   filtram a lista, e o número em cada um mostra quantos vídeos ela tem. Ao adicionar, escolha a categoria
   no seletor ao lado do campo. Para mudar a categoria de um vídeo, use o seletor do card ou arraste o card
   até o botão da categoria. Com uma categoria aberta aparecem **Renomear** e **Excluir** (excluir não
   apaga vídeos: eles vão para "Sem categoria"). No player, Anterior/Próximo seguem a categoria aberta.
7. O botão da lua/sol alterna entre modo claro e escuro (a escolha fica salva).

Links aceitos: `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/shorts/…`, `youtube.com/embed/…`
(também `m.youtube.com`, `/live/…` e o ID de 11 caracteres sozinho).

## Detalhes técnicos

- **ID do vídeo:** extraído do link em `extrairVideoDoLink()` (`app.js`). Link inválido mostra erro e não entra na lista; vídeo repetido é recusado e o card existente pisca.
- **Capa:** `https://img.youtube.com/vi/{ID}/maxresdefault.jpg`. Se não existir (o YouTube devolve uma imagem de 120px), troca para `hqdefault.jpg`. Não há opção de trocar a capa.
- **Título:** oEmbed do YouTube (`https://www.youtube.com/oembed?url=…&format=json`). Se o navegador bloquear, tenta o noembed.com. Se tudo falhar, mostra "Vídeo sem título" e tenta de novo na próxima vez que o app abrir.
- **Player:** iframe do YouTube em um modal. Ao fechar, o iframe é removido e o vídeo para. Nada é baixado.
- **Dados salvos:** chave `estudo-em-video:videos` no localStorage, no formato `[{ id, titulo, shorts, capa, categoria }]`; categorias em `estudo-em-video:categorias` (`[{ id, nome }]`) e o filtro aberto em `estudo-em-video:filtro`.
