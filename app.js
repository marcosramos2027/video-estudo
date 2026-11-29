/* =========================================================
   Estudo em Vídeo — lógica do app
   - Guarda só o LINK (ID) dos vídeos no localStorage
   - Capa: thumbnail oficial do YouTube
   - Título: oEmbed do YouTube
   - Player incorporado do YouTube em um modal
   - Categorias para organizar e filtrar os vídeos
   - Arrastar e soltar com mouse e toque (Pointer Events)
   ========================================================= */

(function () {
  'use strict';

  /* ---------- Constantes ---------- */
  var CHAVE_VIDEOS = 'estudo-em-video:videos';
  var CHAVE_CATEGORIAS = 'estudo-em-video:categorias';
  var CHAVE_FILTRO = 'estudo-em-video:filtro';
  var CHAVE_TEMA = 'estudo-em-video:tema';
  var TITULO_PADRAO = 'Vídeo sem título';
  var TODOS = 'todos';        // filtro: mostra todos os vídeos
  var SEM = 'sem';            // filtro: vídeos sem categoria

  /* ---------- Elementos da página ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var form = $('form-adicionar');
  var campoLink = $('campo-link');
  var campoCategoria = $('campo-categoria');
  var mensagemForm = $('mensagem-form');
  var grade = $('grade');
  var estadoVazio = $('estado-vazio');
  var vazioCategoria = $('vazio-categoria');
  var dicaArrastar = $('dica-arrastar');
  var contador = $('contador');
  var listaCategorias = $('lista-categorias');
  var acoesCategoria = $('acoes-categoria');
  var botaoTema = $('botao-tema');
  var player = $('player');
  var playerVideo = $('player-video');
  var playerTitulo = $('player-titulo');
  var playerPosicao = $('player-posicao');
  var playerLink = $('player-link');
  var playerAviso = $('player-aviso');
  var playerAnterior = $('player-anterior');
  var playerProximo = $('player-proximo');
  var confirmar = $('confirmar');
  var confirmarTitulo = $('confirmar-titulo');
  var confirmarTexto = $('confirmar-texto');
  var confirmarOk = $('confirmar-ok');
  var dialogoCategoria = $('dialogo-categoria');
  var formCategoria = $('form-categoria');
  var dialogoCategoriaTitulo = $('dialogo-categoria-titulo');
  var campoNomeCategoria = $('campo-nome-categoria');
  var erroCategoria = $('erro-categoria');
  var aviso = $('aviso');

  /*
    Cada vídeo da lista é um objeto assim:
    {
      id: 'dQw4w9WgXcQ',        // ID de 11 caracteres
      titulo: 'Nome do vídeo',  // null enquanto carrega
      shorts: false,            // true se veio de um link /shorts/
      capa: 'maxres' | 'hq',    // qual capa funcionou
      categoria: 'c123' | null  // id da categoria (null = sem categoria)
    }
    Cada categoria: { id: 'c123', nome: 'Matemática' }
  */
  var videos = carregar(CHAVE_VIDEOS).filter(function (v) { return v && /^[\w-]{11}$/.test(v.id); });
  var categorias = carregar(CHAVE_CATEGORIAS).filter(function (c) { return c && c.id && c.nome; });
  var filtro = lerTexto(CHAVE_FILTRO) || TODOS;
  var idTocando = null;          // vídeo aberto no player
  var acaoConfirmada = null;     // o que fazer se a pessoa confirmar no diálogo
  var categoriaEditando = null;  // null = criando nova; senão, id da que está sendo renomeada

  /* =========================================================
     1. Armazenamento (localStorage)
     ========================================================= */
  function carregar(chave) {
    try {
      var dados = JSON.parse(localStorage.getItem(chave) || '[]');
      return Array.isArray(dados) ? dados : [];
    } catch (e) {
      return [];
    }
  }
  function lerTexto(chave) {
    try { return localStorage.getItem(chave); } catch (e) { return null; }
  }
  function gravar(chave, valor) {
    try {
      localStorage.setItem(chave, typeof valor === 'string' ? valor : JSON.stringify(valor));
    } catch (e) {
      mostrarAviso('Não foi possível salvar. Verifique se o navegador permite armazenamento.');
    }
  }
  function salvarVideos() { gravar(CHAVE_VIDEOS, videos); }
  function salvarCategorias() { gravar(CHAVE_CATEGORIAS, categorias); }
  function salvarFiltro() { gravar(CHAVE_FILTRO, filtro); }

  function buscarVideo(id) {
    for (var i = 0; i < videos.length; i++) if (videos[i].id === id) return videos[i];
    return null;
  }
  function buscarCategoria(id) {
    for (var i = 0; i < categorias.length; i++) if (categorias[i].id === id) return categorias[i];
    return null;
  }
  function nomeDaCategoria(id) {
    var c = buscarCategoria(id);
    return c ? c.nome : 'Sem categoria';
  }

  // Corrige dados antigos: vídeo apontando para categoria que não existe mais
  videos.forEach(function (v) { if (v.categoria && !buscarCategoria(v.categoria)) v.categoria = null; });
  if (filtro !== TODOS && filtro !== SEM && !buscarCategoria(filtro)) filtro = TODOS;

  /* Vídeos que aparecem na tela com o filtro atual (na ordem da fila) */
  function videosVisiveis() {
    if (filtro === TODOS) return videos.slice();
    return videos.filter(function (v) {
      return filtro === SEM ? !v.categoria : v.categoria === filtro;
    });
  }

  /* =========================================================
     2. Ler o link e extrair o ID do vídeo
     Aceita:
       youtube.com/watch?v=ID
       youtu.be/ID
       youtube.com/shorts/ID
       youtube.com/embed/ID
     (e também m.youtube.com, music.youtube.com, /live/ID e o ID puro)
     Retorna { id, shorts } ou null se o link for inválido.
     ========================================================= */
  function extrairVideoDoLink(texto) {
    var bruto = (texto || '').trim();
    if (!bruto) return null;

    // Só o ID (11 caracteres)
    if (/^[\w-]{11}$/.test(bruto)) return { id: bruto, shorts: false };

    // Adiciona "https://" se a pessoa colou sem
    if (!/^https?:\/\//i.test(bruto)) bruto = 'https://' + bruto;

    var url;
    try { url = new URL(bruto); } catch (e) { return null; }

    var host = url.hostname.toLowerCase().replace(/^www\./, '');
    var partes = url.pathname.split('/').filter(Boolean);
    var id = null;
    var shorts = false;

    if (host === 'youtu.be') {
      id = partes[0];
    } else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) {
      if (partes[0] === 'watch') {
        id = url.searchParams.get('v');
      } else if (['shorts', 'embed', 'live', 'v'].indexOf(partes[0]) !== -1) {
        id = partes[1];
        shorts = partes[0] === 'shorts';
      }
    }

    return id && /^[\w-]{11}$/.test(id) ? { id: id, shorts: shorts } : null;
  }

  /* =========================================================
     3. Título via oEmbed
     Tenta o oEmbed oficial do YouTube. Se o navegador bloquear,
     tenta o noembed.com (mesmo dado, com permissão de acesso).
     ========================================================= */
  function buscarTitulo(id) {
    var linkVideo = 'https://www.youtube.com/watch?v=' + id;
    var fontes = [
      'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(linkVideo),
      'https://noembed.com/embed?url=' + encodeURIComponent(linkVideo)
    ];

    function tentar(i) {
      if (i >= fontes.length) return Promise.resolve(null);
      return fetch(fontes[i])
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (dados) {
          if (dados && typeof dados.title === 'string' && dados.title.trim()) return dados.title.trim();
          return tentar(i + 1);
        })
        .catch(function () { return tentar(i + 1); });
    }
    return tentar(0);
  }

  function atualizarTitulo(id) {
    buscarTitulo(id).then(function (titulo) {
      var video = buscarVideo(id);
      if (!video) return; // foi removido enquanto carregava
      video.titulo = titulo || TITULO_PADRAO;
      video.tituloFalhou = !titulo; // tenta de novo na próxima vez que abrir o app
      salvarVideos();
      var el = grade.querySelector('[data-id="' + id + '"] .card__titulo');
      if (el) preencherTitulo(el, video);
    });
  }

  /* =========================================================
     4. Adicionar vídeo
     ========================================================= */
  form.addEventListener('submit', function (evento) {
    evento.preventDefault();
    var resultado = extrairVideoDoLink(campoLink.value);

    if (!resultado) {
      mostrarMensagem('Esse link não parece ser de um vídeo do YouTube. Confira e tente de novo.', 'erro');
      campoLink.setAttribute('aria-invalid', 'true');
      campoLink.focus();
      return;
    }

    var existente = buscarVideo(resultado.id);
    if (existente) {
      var onde = existente.categoria ? ' (em "' + nomeDaCategoria(existente.categoria) + '")' : '';
      mostrarMensagem('Esse vídeo já está na sua lista' + onde + '.', 'erro');
      campoLink.setAttribute('aria-invalid', 'true');
      destacarCard(resultado.id);
      return;
    }

    var categoria = campoCategoria.value || null;
    videos.push({ id: resultado.id, titulo: null, shorts: resultado.shorts, capa: 'maxres', categoria: categoria });
    salvarVideos();

    // Se o filtro atual esconderia o vídeo novo, mostra a categoria dele
    if (filtro !== TODOS && filtro !== (categoria || SEM)) {
      filtro = categoria || SEM;
      salvarFiltro();
    }
    renderizar();
    atualizarTitulo(resultado.id);

    campoLink.value = '';
    campoLink.removeAttribute('aria-invalid');
    mostrarMensagem('Vídeo adicionado em "' + nomeDaCategoria(categoria) + '".', 'ok');
    destacarCard(resultado.id);
  });

  // Limpa o erro assim que a pessoa volta a digitar
  campoLink.addEventListener('input', function () {
    campoLink.removeAttribute('aria-invalid');
    mostrarMensagem('', '');
  });

  function mostrarMensagem(texto, tipo) {
    mensagemForm.textContent = texto;
    mensagemForm.className = 'adicionar__mensagem' + (tipo ? ' ' + tipo : '');
  }

  function destacarCard(id) {
    var card = grade.querySelector('[data-id="' + id + '"]');
    if (!card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    card.classList.remove('piscar');
    void card.offsetWidth; // reinicia a animação
    card.classList.add('piscar');
  }

  /* =========================================================
     5. Categorias: botões de filtro, criar, renomear, excluir
     ========================================================= */
  function renderizarCategorias() {
    listaCategorias.innerHTML = '';

    var semCategoria = videos.filter(function (v) { return !v.categoria; }).length;
    var itens = [{ valor: TODOS, nome: 'Todos', qtd: videos.length }];
    categorias.forEach(function (c) {
      itens.push({
        valor: c.id,
        nome: c.nome,
        qtd: videos.filter(function (v) { return v.categoria === c.id; }).length
      });
    });
    // "Sem categoria" só aparece quando existem categorias (senão seria igual a "Todos")
    if (categorias.length) itens.push({ valor: SEM, nome: 'Sem categoria', qtd: semCategoria });

    itens.forEach(function (item) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.filtro = item.valor;
      b.setAttribute('aria-pressed', String(filtro === item.valor));
      var nome = document.createElement('span');
      nome.textContent = item.nome;
      var qtd = document.createElement('span');
      qtd.className = 'chip__qtd';
      qtd.textContent = item.qtd;
      b.appendChild(nome);
      b.appendChild(qtd);
      listaCategorias.appendChild(b);
    });

    var nova = document.createElement('button');
    nova.type = 'button';
    nova.className = 'chip chip--nova';
    nova.id = 'botao-nova-categoria';
    nova.textContent = '+ Nova categoria';
    listaCategorias.appendChild(nova);

    // Renomear/Excluir só aparecem com uma categoria de verdade selecionada
    acoesCategoria.hidden = !buscarCategoria(filtro);

    // Opções do seletor do formulário (já vem marcada a categoria que está aberta)
    campoCategoria.innerHTML = opcoesDeCategoria();
    campoCategoria.value = buscarCategoria(filtro) ? filtro : '';
  }

  // Monta as <option> de categoria (usadas no formulário e nos cards)
  function opcoesDeCategoria() {
    var html = '<option value="">Sem categoria</option>';
    categorias.forEach(function (c) {
      html += '<option value="' + c.id + '">' + escaparHtml(c.nome) + '</option>';
    });
    return html;
  }

  function escaparHtml(texto) {
    var div = document.createElement('div');
    div.textContent = texto;
    return div.innerHTML.replace(/"/g, '&quot;');
  }

  // Clique nos botões de categoria
  listaCategorias.addEventListener('click', function (e) {
    var chip = e.target.closest('.chip');
    if (!chip) return;
    if (chip.id === 'botao-nova-categoria') { abrirDialogoCategoria(null); return; }
    filtro = chip.dataset.filtro;
    salvarFiltro();
    renderizar();
  });

  $('botao-renomear').addEventListener('click', function () { abrirDialogoCategoria(filtro); });

  $('botao-excluir-categoria').addEventListener('click', function () {
    var cat = buscarCategoria(filtro);
    if (!cat) return;
    var qtd = videos.filter(function (v) { return v.categoria === cat.id; }).length;
    pedirConfirmacao(
      'Excluir a categoria "' + cat.nome + '"?',
      qtd
        ? 'Os ' + (qtd === 1 ? '1 vídeo dela vai' : qtd + ' vídeos dela vão') + ' para "Sem categoria". Nenhum vídeo é apagado.'
        : 'Ela está vazia. Nenhum vídeo é apagado.',
      'Excluir',
      function () {
        videos.forEach(function (v) { if (v.categoria === cat.id) v.categoria = null; });
        categorias = categorias.filter(function (c) { return c.id !== cat.id; });
        filtro = TODOS;
        salvarVideos(); salvarCategorias(); salvarFiltro();
        renderizar();
        mostrarAviso('Categoria excluída');
      }
    );
  });

  // Diálogo de nome (criar ou renomear)
  function abrirDialogoCategoria(id) {
    categoriaEditando = id;
    var cat = id ? buscarCategoria(id) : null;
    dialogoCategoriaTitulo.textContent = cat ? 'Renomear categoria' : 'Nova categoria';
    campoNomeCategoria.value = cat ? cat.nome : '';
    erroCategoria.textContent = '';
    dialogoCategoria.showModal();
    campoNomeCategoria.focus();
    campoNomeCategoria.select();
  }

  formCategoria.addEventListener('submit', function (e) {
    // "Cancelar" fecha normalmente
    if (e.submitter && e.submitter.value === 'cancelar') return;
    e.preventDefault();

    var nome = campoNomeCategoria.value.replace(/\s+/g, ' ').trim();
    if (!nome) { erroCategoria.textContent = 'Digite um nome para a categoria.'; return; }
    var repetida = categorias.some(function (c) {
      return c.id !== categoriaEditando && c.nome.toLowerCase() === nome.toLowerCase();
    });
    if (repetida) { erroCategoria.textContent = 'Já existe uma categoria com esse nome.'; return; }

    if (categoriaEditando) {
      buscarCategoria(categoriaEditando).nome = nome;
      mostrarAviso('Categoria renomeada');
    } else {
      var nova = { id: 'c' + Date.now().toString(36), nome: nome };
      categorias.push(nova);
      filtro = nova.id; // já abre a categoria nova
      salvarFiltro();
      mostrarAviso('Categoria "' + nome + '" criada');
    }
    salvarCategorias();
    dialogoCategoria.close();
    renderizar();
  });
  campoNomeCategoria.addEventListener('input', function () { erroCategoria.textContent = ''; });

  // Muda a categoria de um vídeo (pelo seletor do card ou soltando no botão)
  function moverParaCategoria(idVideo, idCategoria) {
    var video = buscarVideo(idVideo);
    if (!video || (video.categoria || null) === (idCategoria || null)) return;
    video.categoria = idCategoria || null;
    salvarVideos();
    renderizar();
    mostrarAviso('Movido para "' + nomeDaCategoria(video.categoria) + '"');
  }

  /* =========================================================
     6. Desenhar a lista de cards
     ========================================================= */
  var ICONE_ALCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></g></svg>';
  var ICONE_LIXEIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICONE_PLAY = '<svg viewBox="0 0 68 48" aria-hidden="true"><path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.3.3 34 .3 34 .3s-21.3 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.7 47.7 34 47.7 34 47.7s21.3 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="#f00"/><path d="M27 34l18-10-18-10z" fill="#fff"/></svg>';

  function renderizar() {
    renderizarCategorias();

    var lista = videosVisiveis();
    var opcoes = opcoesDeCategoria();
    grade.innerHTML = '';
    lista.forEach(function (video, indice) {
      grade.appendChild(criarCard(video, indice, opcoes));
    });

    var total = videos.length;
    estadoVazio.hidden = total > 0;
    vazioCategoria.hidden = !(total > 0 && lista.length === 0);
    vazioCategoria.textContent = filtro === SEM
      ? 'Todos os seus vídeos já têm categoria.'
      : 'Nenhum vídeo em "' + nomeDaCategoria(filtro) + '" ainda. Adicione um link acima ou mude a categoria de um vídeo pelo card.';
    dicaArrastar.hidden = lista.length < 2;
    contador.textContent = total === 0 ? 'Nenhum vídeo na fila'
      : total === 1 ? '1 vídeo na fila'
      : total + ' vídeos na fila';
  }

  function criarCard(video, indice, opcoes) {
    var li = document.createElement('li');
    li.className = 'card';
    li.dataset.id = video.id;

    // Área clicável (capa + título) que abre o player
    var abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'card__abrir';
    abrir.setAttribute('aria-label', 'Assistir vídeo ' + (indice + 1));

    var capa = document.createElement('div');
    capa.className = 'card__capa';

    var img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    configurarCapa(img, video);
    capa.appendChild(img);

    capa.insertAdjacentHTML('beforeend',
      '<span class="card__play">' + ICONE_PLAY + '</span>' +
      '<span class="card__numero">' + (indice + 1) + '</span>' +
      (video.shorts ? '<span class="card__selo">Shorts</span>' : ''));
    abrir.appendChild(capa);
    li.appendChild(abrir);

    // Rodapé: alça de arrastar, título + categoria, botão remover
    var rodape = document.createElement('div');
    rodape.className = 'card__rodape';

    var alca = document.createElement('button');
    alca.type = 'button';
    alca.className = 'card__alca';
    alca.title = 'Arraste para reordenar (ou use as setas do teclado)';
    alca.setAttribute('aria-label', 'Mover vídeo ' + (indice + 1) + '. Use as setas para mudar a posição');
    alca.innerHTML = ICONE_ALCA;

    var meio = document.createElement('div');
    meio.className = 'card__meio';

    var titulo = document.createElement('h3');
    titulo.className = 'card__titulo';
    preencherTitulo(titulo, video);
    meio.appendChild(titulo);

    // Seletor de categoria (só aparece se já existe alguma categoria)
    if (categorias.length) {
      var seletor = document.createElement('select');
      seletor.className = 'card__categoria';
      seletor.setAttribute('aria-label', 'Categoria do vídeo');
      seletor.title = 'Mudar categoria';
      seletor.innerHTML = opcoes;
      seletor.value = video.categoria || '';
      meio.appendChild(seletor);
    }

    var remover = document.createElement('button');
    remover.type = 'button';
    remover.className = 'card__remover';
    remover.title = 'Remover vídeo';
    remover.setAttribute('aria-label', 'Remover vídeo ' + (indice + 1));
    remover.innerHTML = ICONE_LIXEIRA;

    rodape.appendChild(alca);
    rodape.appendChild(meio);
    rodape.appendChild(remover);
    li.appendChild(rodape);
    return li;
  }

  function preencherTitulo(el, video) {
    el.classList.remove('carregando', 'sem-titulo');
    if (video.titulo === null || video.titulo === undefined) {
      el.textContent = 'Carregando título…';
      el.classList.add('carregando');
    } else {
      el.textContent = video.titulo;
      el.title = video.titulo;
      if (video.titulo === TITULO_PADRAO) el.classList.add('sem-titulo');
    }
    var botao = el.closest('.card') && el.closest('.card').querySelector('.card__abrir');
    if (botao && video.titulo) botao.setAttribute('aria-label', 'Assistir: ' + video.titulo);
  }

  /*
    Capa oficial do YouTube.
    Tenta a de alta resolução (maxresdefault). Quando ela não existe,
    o YouTube devolve uma imagem cinza de 120px — nesse caso (ou em erro)
    troca para a hqdefault, que sempre existe.
  */
  function configurarCapa(img, video) {
    var base = 'https://img.youtube.com/vi/' + video.id + '/';
    img.src = base + (video.capa === 'hq' ? 'hqdefault.jpg' : 'maxresdefault.jpg');

    function usarHq() {
      if (video.capa === 'hq') return;
      video.capa = 'hq';
      salvarVideos();
      img.src = base + 'hqdefault.jpg';
    }
    img.addEventListener('load', function () { if (img.naturalWidth <= 120) usarHq(); });
    img.addEventListener('error', function () {
      if (video.capa !== 'hq') usarHq();
      else img.style.visibility = 'hidden'; // sem internet: mostra só o fundo da capa
    });
  }

  /* =========================================================
     7. Cliques nos cards (abrir, remover, mudar categoria)
     ========================================================= */
  var ignorarProximoClique = false; // evita abrir o vídeo logo após arrastar

  grade.addEventListener('click', function (evento) {
    if (ignorarProximoClique) { ignorarProximoClique = false; return; }
    var card = evento.target.closest('.card');
    if (!card) return;

    if (evento.target.closest('.card__remover')) {
      pedirRemocao(card.dataset.id);
    } else if (evento.target.closest('.card__abrir')) {
      abrirPlayer(card.dataset.id);
    }
  });

  grade.addEventListener('change', function (evento) {
    if (!evento.target.matches('.card__categoria')) return;
    moverParaCategoria(evento.target.closest('.card').dataset.id, evento.target.value);
  });

  /* =========================================================
     8. Player incorporado (iframe do YouTube)
     O vídeo NÃO é baixado: o próprio YouTube toca dentro do app.
     Anterior/Próximo seguem a lista que está na tela (a categoria aberta).
     ========================================================= */
  function abrirPlayer(id) {
    var lista = videosVisiveis();
    var indice = lista.findIndex(function (v) { return v.id === id; });
    if (indice === -1) return;
    var video = lista[indice];
    idTocando = id;

    var parametros = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
    if (location.protocol.indexOf('http') === 0) parametros.set('origin', location.origin);

    var iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube.com/embed/' + id + '?' + parametros.toString();
    iframe.title = video.titulo || 'Player do YouTube';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';

    playerVideo.innerHTML = '';
    playerVideo.classList.toggle('vertical', !!video.shorts);
    playerVideo.appendChild(iframe);

    playerTitulo.textContent = video.titulo || TITULO_PADRAO;
    playerPosicao.textContent = (filtro === TODOS ? '' : nomeDaCategoria(filtro === SEM ? null : filtro) + ' · ') +
      'Vídeo ' + (indice + 1) + ' de ' + lista.length;
    playerLink.href = 'https://www.youtube.com/watch?v=' + id;
    playerAnterior.disabled = indice === 0;
    playerProximo.disabled = indice === lista.length - 1;

    // Aberto direto do arquivo (file://) o YouTube costuma recusar o player
    playerAviso.hidden = location.protocol !== 'file:';
    playerAviso.textContent = 'Se aparecer um erro no player, abra o app por um endereço http(s) ' +
      '(veja o README) ou use o link "Abrir no YouTube".';

    if (!player.open) player.showModal();
  }

  function fecharPlayer() {
    if (player.open) player.close();
  }

  // Ao fechar, remove o iframe para o vídeo parar de tocar
  player.addEventListener('close', function () {
    playerVideo.innerHTML = '';
    idTocando = null;
  });
  $('player-fechar').addEventListener('click', fecharPlayer);
  // Clique fora da caixa fecha o player
  player.addEventListener('click', function (e) { if (e.target === player) fecharPlayer(); });

  function irPara(passo) {
    var lista = videosVisiveis();
    var i = lista.findIndex(function (v) { return v.id === idTocando; });
    var alvo = lista[i + passo];
    if (alvo) abrirPlayer(alvo.id);
  }
  playerAnterior.addEventListener('click', function () { irPara(-1); });
  playerProximo.addEventListener('click', function () { irPara(1); });

  /* =========================================================
     9. Confirmação (remover vídeo / excluir categoria)
     ========================================================= */
  function pedirConfirmacao(titulo, texto, rotuloBotao, aoConfirmar) {
    confirmarTitulo.textContent = titulo;
    confirmarTexto.textContent = texto;
    confirmarOk.textContent = rotuloBotao;
    acaoConfirmada = aoConfirmar;
    confirmar.returnValue = '';
    confirmar.showModal();
  }

  confirmar.addEventListener('close', function () {
    var acao = acaoConfirmada;
    acaoConfirmada = null;
    if (confirmar.returnValue === 'ok' && acao) acao();
  });

  function pedirRemocao(id) {
    var video = buscarVideo(id);
    if (!video) return;
    pedirConfirmacao(
      'Remover este vídeo?',
      '"' + (video.titulo || TITULO_PADRAO) + '" sai da sua lista. Você pode adicioná-lo de novo depois pelo link.',
      'Remover',
      function () {
        videos = videos.filter(function (v) { return v.id !== id; });
        salvarVideos();
        renderizar();
        mostrarAviso('Vídeo removido');
      }
    );
  }

  /* =========================================================
     10. Arrastar e soltar (mouse + toque)
     - Mouse: arraste o card inteiro (ou pela alça).
     - Toque: arraste pela alça ⠿ (assim a página continua rolando
       normalmente quando você desliza o dedo sobre a capa).
     - Soltar em cima de um botão de categoria move o vídeo para ela.
     ========================================================= */
  var arraste = null;

  // Desliga o "arrastar imagem" nativo do navegador, que atrapalharia
  grade.addEventListener('dragstart', function (e) { e.preventDefault(); });

  grade.addEventListener('pointerdown', function (e) {
    var card = e.target.closest('.card');
    if (!card || e.button !== 0) return;
    if (e.target.closest('.card__remover, .card__categoria')) return;

    var naAlca = !!e.target.closest('.card__alca');
    if (e.pointerType !== 'mouse' && !naAlca) return;
    if (naAlca) e.preventDefault();

    arraste = {
      card: card,
      pointerId: e.pointerId,
      inicioX: e.clientX,
      inicioY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      naAlca: naAlca,
      ativo: false,
      fantasma: null,
      chipAlvo: null,
      deslocX: 0,
      deslocY: 0,
      animacao: 0
    };
  });

  document.addEventListener('pointermove', function (e) {
    if (!arraste || e.pointerId !== arraste.pointerId) return;
    arraste.x = e.clientX;
    arraste.y = e.clientY;

    if (!arraste.ativo) {
      // Só começa a arrastar depois de mover alguns pixels (senão é um clique)
      var distancia = Math.hypot(e.clientX - arraste.inicioX, e.clientY - arraste.inicioY);
      if (distancia < (arraste.naAlca ? 3 : 8)) return;
      iniciarArraste();
    }
    e.preventDefault();
    moverFantasma();
    reposicionar();
  }, { passive: false });

  document.addEventListener('pointerup', terminarArraste);
  document.addEventListener('pointercancel', terminarArraste);

  function iniciarArraste() {
    var card = arraste.card;
    var r = card.getBoundingClientRect();
    arraste.ativo = true;
    arraste.deslocX = arraste.inicioX - r.left;
    arraste.deslocY = arraste.inicioY - r.top;

    // Cópia visual que acompanha o ponteiro
    var fantasma = card.cloneNode(true);
    fantasma.classList.add('fantasma');
    fantasma.classList.remove('piscar');
    fantasma.style.width = r.width + 'px';
    fantasma.style.height = r.height + 'px';
    fantasma.style.left = '0px';
    fantasma.style.top = '0px';
    fantasma.setAttribute('aria-hidden', 'true');
    document.body.appendChild(fantasma);
    arraste.fantasma = fantasma;

    card.classList.add('arrastando');
    document.body.classList.add('arrastando-ativo');
    rolarAutomaticamente();
  }

  function moverFantasma() {
    var x = arraste.x - arraste.deslocX;
    var y = arraste.y - arraste.deslocY;
    arraste.fantasma.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(1.5deg) scale(1.03)';
  }

  // Descobre o que está sob o ponteiro: outro card (reordenar) ou uma categoria (mover)
  function reposicionar() {
    var alvoEl = document.elementFromPoint(arraste.x, arraste.y);

    // Em cima de um botão de categoria?
    var chip = alvoEl && alvoEl.closest('.chip[data-filtro]');
    if (chip && chip.dataset.filtro === TODOS) chip = null;
    if (chip !== arraste.chipAlvo) {
      if (arraste.chipAlvo) arraste.chipAlvo.classList.remove('alvo-soltar');
      if (chip) chip.classList.add('alvo-soltar');
      arraste.chipAlvo = chip;
    }
    if (chip) return;

    var alvo = alvoEl && alvoEl.closest('#grade .card');
    var card = arraste.card;
    if (!alvo || alvo === card) return;

    var cards = Array.prototype.slice.call(grade.children);
    var posicoesAntes = guardarPosicoes(cards);

    if (cards.indexOf(card) < cards.indexOf(alvo)) alvo.after(card);
    else alvo.before(card);

    animarMudanca(cards, posicoesAntes);
  }

  // Animação suave (técnica "FLIP"): os cards deslizam para o novo lugar
  function guardarPosicoes(cards) {
    var mapa = new Map();
    cards.forEach(function (c) { mapa.set(c, c.getBoundingClientRect()); });
    return mapa;
  }
  function animarMudanca(cards, antes) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cards.forEach(function (c) {
      var a = antes.get(c);
      var d = c.getBoundingClientRect();
      var dx = a.left - d.left;
      var dy = a.top - d.top;
      if (!dx && !dy) return;
      c.animate(
        [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }],
        { duration: 180, easing: 'ease-out' }
      );
    });
  }

  // Rola a página quando o ponteiro chega perto do topo ou do rodapé
  function rolarAutomaticamente() {
    if (!arraste || !arraste.ativo) return;
    var margem = 70;
    var vel = 0;
    if (arraste.y < margem) vel = -Math.ceil((margem - arraste.y) / 5);
    else if (arraste.y > window.innerHeight - margem) vel = Math.ceil((arraste.y - (window.innerHeight - margem)) / 5);
    if (vel) {
      window.scrollBy(0, vel);
      reposicionar();
    }
    arraste.animacao = requestAnimationFrame(rolarAutomaticamente);
  }

  function terminarArraste(e) {
    if (!arraste || (e && e.pointerId !== arraste.pointerId)) return;
    if (arraste.ativo) {
      cancelAnimationFrame(arraste.animacao);
      arraste.fantasma.remove();
      arraste.card.classList.remove('arrastando');
      document.body.classList.remove('arrastando-ativo');

      if (arraste.chipAlvo) {
        // Soltou em cima de uma categoria
        var destino = arraste.chipAlvo.dataset.filtro;
        arraste.chipAlvo.classList.remove('alvo-soltar');
        moverParaCategoria(arraste.card.dataset.id, destino === SEM ? null : destino);
        renderizar(); // garante que o card volte ao lugar se nada mudou
      } else {
        salvarOrdemDaTela();
      }
      ignorarProximoClique = true;
      setTimeout(function () { ignorarProximoClique = false; }, 0);
    }
    arraste = null;
  }

  /*
    Lê a ordem dos cards na tela e salva.
    Com um filtro ligado, só parte da fila está visível: os vídeos visíveis
    trocam de lugar entre si e os outros continuam onde estavam.
  */
  function salvarOrdemDaTela() {
    var ordemVisivel = Array.prototype.map.call(grade.children, function (c) { return c.dataset.id; });
    var visiveis = new Set(ordemVisivel);
    var k = 0;
    videos = videos.map(function (v) {
      return visiveis.has(v.id) ? buscarVideo(ordemVisivel[k++]) : v;
    });
    salvarVideos();
    renderizar();
  }

  // Reordenar pelo teclado: foco na alça + setas
  grade.addEventListener('keydown', function (e) {
    var alca = e.target.closest('.card__alca');
    if (!alca) return;
    var passo = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!passo) return;
    e.preventDefault();

    var id = alca.closest('.card').dataset.id;
    var lista = videosVisiveis();
    var i = lista.findIndex(function (v) { return v.id === id; });
    var vizinho = lista[i + passo];
    if (!vizinho) return;

    // Troca os dois de lugar na fila completa
    var a = videos.indexOf(lista[i]);
    var b = videos.indexOf(vizinho);
    videos[a] = vizinho;
    videos[b] = lista[i];
    salvarVideos();
    renderizar();
    var nova = grade.querySelector('[data-id="' + id + '"] .card__alca');
    if (nova) nova.focus();
    mostrarAviso('Movido para a posição ' + (i + passo + 1));
  });

  /* =========================================================
     11. Tema claro / escuro
     ========================================================= */
  function aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    var escuro = tema === 'dark';
    botaoTema.setAttribute('aria-label', escuro ? 'Ativar modo claro' : 'Ativar modo escuro');
  }
  botaoTema.addEventListener('click', function () {
    var novo = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    aplicarTema(novo);
    gravar(CHAVE_TEMA, novo);
  });

  /* =========================================================
     12. Aviso rápido (toast)
     ========================================================= */
  var temporizadorAviso = 0;
  function mostrarAviso(texto) {
    aviso.textContent = texto;
    aviso.hidden = false;
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(function () { aviso.hidden = true; }, 2600);
  }

  /* =========================================================
     Início
     ========================================================= */
  aplicarTema(document.documentElement.getAttribute('data-theme') || 'light');
  renderizar();
  // Busca títulos que ficaram pendentes (ex.: app fechado durante o carregamento)
  // e tenta de novo os que falharam (ex.: estava sem internet)
  videos.forEach(function (v) {
    if (v.titulo === null || v.titulo === undefined || v.tituloFalhou) atualizarTitulo(v.id);
  });
})();
