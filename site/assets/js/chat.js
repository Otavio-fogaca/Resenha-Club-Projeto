/* Chat do aluno */
(function () {
  var C = window.RESENHA, $ = U.$, rich = U.rich;
  var API_URL = C.API_CHAT;
  var HISTORICO = 20;       // mensagens anteriores carregadas ao entrar
  var TEMPO_MAX_MS = 90000; // tempo máximo de espera pela resposta
  var sb = null, ocupado = false;

  function iniciar(cliente, perfil, user) {
    sb = cliente;
    $('quem').textContent = perfil.nome || '';
    U.avatar(perfil.nome);
    carregarHistorico(user.id);
    $('txt').focus();
  }
  $('btn-sair').addEventListener('click', function () { Auth.sair(); });

  // Sócrates muda de pose: repouso, atento (digitando/aguardando) e resposta (4 s após responder)
  var BASE_IMG = $('socrates-img').getAttribute('src').replace('socrates-repouso.png', '');
  var POSES = {
    repouso: { f: 'socrates-repouso.png', alt: 'Sócrates em repouso' },
    atento: { f: 'socrates-atento.png', alt: 'Sócrates atento, pensando na pergunta' },
    resposta: { f: 'socrates-resposta.png', alt: 'Sócrates apontando o dedo para cima enquanto responde' }
  };
  Object.keys(POSES).forEach(function (k) { new Image().src = BASE_IMG + POSES[k].f; });
  var timerPose = null;
  function socrates(pose) {
    clearTimeout(timerPose);
    var p = POSES[pose] || POSES.repouso, img = $('socrates-img');
    img.src = BASE_IMG + p.f; img.alt = p.alt;
    if (pose === 'resposta') {
      timerPose = setTimeout(function () { socrates($('txt').value.trim() ? 'atento' : 'repouso'); }, 4200);
    }
  }

  function vazio() {
    var m = $('msgs');
    m.innerHTML = '<div class="vazio" id="vazio"><strong>Pergunte sobre seus livros</strong>' +
      'Eu respondo com base nos livros do acervo da escola e te ajudo a pensar sobre o que você leu.</div>';
  }

  function carregarHistorico(uid) {
    $('msgs').innerHTML = '';
    sb.from('mensagens').select('pergunta,resposta,criada_em')
      .eq('aluno_id', uid).eq('origem', 'aluno')
      .order('criada_em', { ascending: false }).limit(HISTORICO)
      .then(function (r) {
        var linhas = (r.data || []).slice().reverse();
        if (!linhas.length) { vazio(); return; }
        linhas.forEach(function (l) {
          addMsg('user', l.pergunta);
          addMsg('bot', l.resposta);
        });
        rolar();
      });
  }

  // ===== Mensagens =====
  function rolar() { var m = $('msgs'); m.scrollTop = m.scrollHeight; }
  function addMsg(papel, texto, extra) {
    var v = $('vazio'); if (v) v.remove();
    var d = document.createElement('div');
    d.className = 'bubble ' + papel + (extra ? ' ' + extra : '');
    d.innerHTML = rich(String(texto || '').trim());
    $('msgs').appendChild(d); rolar();
    return d;
  }
  function atualizar(d, texto, falha) {
    d.className = 'bubble bot' + (falha ? ' fail' : '');
    d.innerHTML = rich(String(texto || '').trim());
    rolar();
  }
  function ocupar(b) {
    ocupado = b; $('btn-enviar').disabled = b; $('txt').disabled = b;
    if (!b) $('txt').focus();
  }

  function chamar(token, pergunta) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, TEMPO_MAX_MS);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ pergunta: pergunta }),
      signal: ctrl.signal
    }).finally(function () { clearTimeout(t); });
  }

  async function enviar(pergunta) {
    addMsg('user', pergunta);
    var bolha = addMsg('bot', 'Pensando…', 'pending');
    ocupar(true);
    socrates('atento');
    try {
      var s = await sb.auth.getSession();
      if (!s.data.session) throw { tipo: 'sessao' };
      var r = await chamar(s.data.session.access_token, pergunta);
      if (r.status === 401) {                       // token pode ter vencido: renova uma vez
        var n = await sb.auth.refreshSession();
        if (!n.data || !n.data.session) throw { tipo: 'sessao' };
        r = await chamar(n.data.session.access_token, pergunta);
      }
      if (r.status === 401) throw { tipo: 'sessao' };
      if (r.status === 403) throw { tipo: 'acesso' };
      if (r.status === 429) {
        var lim = await r.json().catch(function () { return {}; });
        throw { tipo: 'limite', texto: lim && lim.mensagem };
      }
      if (!r.ok) throw { tipo: 'servidor' };
      var j = await r.json();
      if (!j || !j.resposta) throw { tipo: 'servidor' };
      atualizar(bolha, j.resposta, false);
      socrates('resposta');
    } catch (e) {
      socrates('repouso');
      var msg = 'Não consegui responder agora. Tente de novo em instantes.';
      if (e && e.tipo === 'sessao') {
        msg = 'Sua sessão expirou. Entre de novo para continuar.';
        setTimeout(function () { Auth.sair(); }, 2500);
      } else if (e && e.tipo === 'limite') {
        msg = e.texto || 'Você chegou ao limite de perguntas. Tente mais tarde.';
      } else if (e && e.tipo === 'acesso') {
        msg = 'Esta conta não tem acesso ao chat de alunos.';
      } else if (e && e.name === 'AbortError') {
        msg = 'A resposta demorou demais. Tente de novo.';
      }
      atualizar(bolha, msg, true);
    } finally {
      ocupar(false);
    }
  }

  $('form-msg').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (ocupado) return;
    var texto = $('txt').value.trim();
    if (!texto) return;
    $('txt').value = ''; ajustar();
    enviar(texto);
  });

  function ajustar() {
    var t = $('txt');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 140) + 'px';
    $('cnt').textContent = t.value.length + '/1000';
  }
  $('txt').addEventListener('input', function () { ajustar(); if (!ocupado) socrates(this.value.trim() ? 'atento' : 'repouso'); });
  $('txt').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      $('form-msg').requestSubmit();
    }
  });


  Auth.exigir(['aluno'], iniciar);
})();
