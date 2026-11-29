/* =========================================================
   Estudo em Vídeo — lógica do app
   - Guarda só o LINK (ID) dos vídeos no localStorage
   - Capa: thumbnail oficial do YouTube
   - Título: oEmbed do YouTube
   - Player incorporado do YouTube em um modal
   - Arrastar e soltar com mouse e toque (Pointer Events)
   ========================================================= */

(function () {
  'use strict';

  /* ---------- Constantes ---------- */
  var CHAVE_VIDEOS = 'estudo-em-video:videos';
  var CHAVE_TEMA = 'estudo-em-video:tema';
  var TITULO_PADRAO = 'Vídeo sem título';

  /* ---------- Elementos da página ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var form = $('form-adicionar');
  var campoLink = $('campo-link');
  var botaoAdicionar = $('botao-adicionar');
  var mensagemForm = $('mensagem-form');
  var grade = $('grade');
  var estadoVazio = $('estado-vazio');
  var dicaArrastar = $('dica-arrastar');
  var contador = $('contador');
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
  var confirmarTexto = $('confirmar-texto');
  var aviso = $('aviso');

  /*
    Cada vídeo da lista é um objeto assim:
    {
      id: 'dQw4w9WgXcQ',        // ID de 11 caracteres
      titulo: 'Nome do vídeo',  // null enquanto carrega
      shorts: false,            // true se veio de um link /shorts/
      capa: 'maxres' | 'hq'     // qual capa funcionou
    }
  */
  var videos = carregarVideos();
  var idTocando = null;       // vídeo aberto no player
  var idParaRemover = null;   // vídeo aguardando confirmação

  /* =========================================================
     1. Armazenamento (localStorage)
     ========================================================= */
  function carregarVideos() {
    try {
      var dados = JSON.parse(localStorage.getItem(CHAVE_VIDEOS) || '[]');
      // Mantém só itens válidos (proteção contra dados corrompidos)
      return Array.isArray(dados)
        ? dados.filter(function (v) { return v && /^[\w-]{11}$/.test(v.id); })
        : [];
    } catch (e) {
      return [];
    }
  }

  function salvarVideos() {
    try {
      localStorage.setItem(CHAVE_VIDEOS, JSON.stringify(videos));
    } catch (e) {
      mostrarAviso('Não foi possível salvar. Verifique se o navegador permite armazenamento.');
    }
  }

  function buscarVideo(id) {
    for (var i = 0; i < videos.length; i++) if (videos[i].id === id) return videos[i];
    return null;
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

    if (buscarVideo(resultado.id)) {
      mostrarMensagem('Esse vídeo já está na sua lista.', 'erro');
      campoLink.setAttribute('aria-invalid', 'true');
      destacarCard(resultado.id);
      return;
    }

    videos.push({ id: resultado.id, titulo: null, shorts: resultado.shorts, capa: 'maxres' });
    salvarVideos();
    renderizar();
    atualizarTitulo(resultado.id);

    campoLink.value = '';
    campoLink.removeAttribute('aria-invalid');
    mostrarMensagem('Vídeo adicionado ao fim da fila.', 'ok');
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
     5. Desenhar a lista de cards
     ========================================================= */
  var ICONE_ALCA = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></g></svg>';
  var ICONE_LIXEIRA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICONE_PLAY = '<svg viewBox="0 0 68 48" aria-hidden="true"><path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.3.3 34 .3 34 .3s-21.3 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.7 47.7 34 47.7 34 47.7s21.3 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="#f00"/><path d="M27 34l18-10-18-10z" fill="#fff"/></svg>';

  function renderizar() {
    grade.innerHTML = '';
    videos.forEach(function (video, indice) {
      grade.appendChild(criarCard(video, indice));
    });

    var total = videos.length;
    estadoVazio.hidden = total > 0;
    dicaArrastar.hidden = total < 2;
    contador.textContent = total === 0 ? 'Nenhum vídeo na fila'
      : total === 1 ? '1 vídeo na fila'
      : total + ' vídeos na fila';
  }

  function criarCard(video, indice) {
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

    // Rodapé: alça de arrastar, título e botão remover
    var rodape = document.createElement('div');
    rodape.className = 'card__rodape';

    var alca = document.createElement('button');
    alca.type = 'button';
    alca.className = 'card__alca';
    alca.title = 'Arraste para reordenar (ou use as setas do teclado)';
    alca.setAttribute('aria-label', 'Mover vídeo ' + (indice + 1) + '. Use as setas para mudar a posição');
    alca.innerHTML = ICONE_ALCA;

    var titulo = document.createElement('h3');
    titulo.className = 'card__titulo';
    preencherTitulo(titulo, video);

    var remover = document.createElement('button');
    remover.type = 'button';
    remover.className = 'card__remover';
    remover.title = 'Remover vídeo';
    remover.setAttribute('aria-label', 'Remover vídeo ' + (indice + 1));
    remover.innerHTML = ICONE_LIXEIRA;

    rodape.appendChild(alca);
    rodape.appendChild(titulo);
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
     6. Cliques nos cards (abrir e remover)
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

  /* =========================================================
     7. Player incorporado (iframe do YouTube)
     O vídeo NÃO é baixado: o próprio YouTube toca dentro do app.
     ========================================================= */
  function abrirPlayer(id) {
    var indice = videos.findIndex(function (v) { return v.id === id; });
    if (indice === -1) return;
    var video = videos[indice];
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
    playerPosicao.textContent = 'Vídeo ' + (indice + 1) + ' de ' + videos.length;
    playerLink.href = 'https://www.youtube.com/watch?v=' + id;
    playerAnterior.disabled = indice === 0;
    playerProximo.disabled = indice === videos.length - 1;

    // Aberto direto do arquivo (file://) o YouTube costuma recusar o player
    playerAviso.hidden = location.protocol !== 'file:';
    playerAviso.textContent = 'Se aparecer um erro no player, abra o app por um endereço http(s) ' +
      '(veja o LEIAME) ou use o link "Abrir no YouTube".';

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
    var i = videos.findIndex(function (v) { return v.id === idTocando; });
    var alvo = videos[i + passo];
    if (alvo) abrirPlayer(alvo.id);
  }
  playerAnterior.addEventListener('click', function () { irPara(-1); });
  playerProximo.addEventListener('click', function () { irPara(1); });

  /* =========================================================
     8. Remover com confirmação
     ========================================================= */
  function pedirRemocao(id) {
    var video = buscarVideo(id);
    if (!video) return;
    idParaRemover = id;
    confirmarTexto.textContent = '"' + (video.titulo || TITULO_PADRAO) +
      '" sai da sua lista. Você pode adicioná-lo de novo depois pelo link.';
    confirmar.returnValue = '';
    confirmar.showModal();
  }

  confirmar.addEventListener('close', function () {
    if (confirmar.returnValue === 'remover' && idParaRemover) {
      videos = videos.filter(function (v) { return v.id !== idParaRemover; });
      salvarVideos();
      renderizar();
      mostrarAviso('Vídeo removido');
    }
    idParaRemover = null;
  });

  /* =========================================================
     9. Arrastar e soltar (mouse + toque)
     - Mouse: arraste o card inteiro (ou pela alça).
     - Toque: arraste pela alça ⠿ (assim a página continua rolando
       normalmente quando você desliza o dedo sobre a capa).
     ========================================================= */
  var arraste = null;

  // Desliga o "arrastar imagem" nativo do navegador, que atrapalharia
  grade.addEventListener('dragstart', function (e) { e.preventDefault(); });

  grade.addEventListener('pointerdown', function (e) {
    var card = e.target.closest('.card');
    if (!card || e.button !== 0) return;
    if (e.target.closest('.card__remover')) return;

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

  // Descobre sobre qual card o ponteiro está e move o card arrastado para lá
  function reposicionar() {
    var alvoEl = document.elementFromPoint(arraste.x, arraste.y);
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
    var estava = arraste.ativo;
    if (estava) {
      cancelAnimationFrame(arraste.animacao);
      arraste.fantasma.remove();
      arraste.card.classList.remove('arrastando');
      document.body.classList.remove('arrastando-ativo');
      salvarOrdemDaTela();
      ignorarProximoClique = true;
      setTimeout(function () { ignorarProximoClique = false; }, 0);
    }
    arraste = null;
  }

  // Lê a ordem dos cards na tela e salva
  function salvarOrdemDaTela() {
    var ordem = Array.prototype.map.call(grade.children, function (c) { return c.dataset.id; });
    videos.sort(function (a, b) { return ordem.indexOf(a.id) - ordem.indexOf(b.id); });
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
    var i = videos.findIndex(function (v) { return v.id === id; });
    var j = i + passo;
    if (j < 0 || j >= videos.length) return;
    var item = videos.splice(i, 1)[0];
    videos.splice(j, 0, item);
    salvarVideos();
    renderizar();
    var nova = grade.querySelector('[data-id="' + id + '"] .card__alca');
    if (nova) nova.focus();
    mostrarAviso('Movido para a posição ' + (j + 1));
  });

  /* =========================================================
     10. Tema claro / escuro
     ========================================================= */
  function aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    var escuro = tema === 'dark';
    botaoTema.setAttribute('aria-label', escuro ? 'Ativar modo claro' : 'Ativar modo escuro');
  }
  botaoTema.addEventListener('click', function () {
    var novo = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    aplicarTema(novo);
    try { localStorage.setItem(CHAVE_TEMA, novo); } catch (e) { /* ignora */ }
  });

  /* =========================================================
     11. Aviso rápido (toast)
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
