/* Painel do professor */
(function () {
  var $ = U.$, esc = U.esc, rich = U.rich, quando = U.quando;
  var PAGINA = 50;
  var STATUS = { respondido: 'Respondida', sem_fonte: 'Sem fonte', bloqueado: 'Bloqueada', retido_saida: 'Retida na saída' };
  var S = { turmas: [], alunos: [], rows: [], total: 0, pagina: 0, carregando: false };
  var sb = null;

  function iniciar(cliente, perfil, user) {
    sb = cliente;
    $('quem').textContent = perfil.nome || user.email;
    U.avatar(perfil.nome || user.email);
    iniciarDados(false);
  }
  function iniciarDados(manter) {
    Promise.all([
      sb.from('turmas').select('id,nome').order('nome'),
      sb.from('perfis').select('id,nome,turma_id,matricula,ativo').eq('papel', 'aluno').order('nome').range(0, 4999)
    ]).then(function (res) {
      S.turmas = res[0].data || [];
      S.alunos = res[1].data || [];
      var t = $('f-turma').value, al = $('f-aluno').value;
      preencherTurmas();
      if (manter) $('f-turma').value = t;
      preencherAlunos();
      if (manter) $('f-aluno').value = al;
      desenharChips();
      $('st-turmas').textContent = S.turmas.length;
      $('st-alunos').textContent = S.alunos.filter(function (a) { return a.ativo !== false; }).length;
      buscar(true);
    });
  }
  $('btn-sair').addEventListener('click', function () { Auth.sair(); });

  // Turmas a que este professor tem acesso (vêm filtradas pelo RLS) e quantos alunos cada uma tem.
  function desenharChips() {
    var box = $('minhas-turmas');
    if (!S.turmas.length) {
      box.innerHTML = '<div class="warn-box" style="margin:0">Nenhuma turma está atribuída ao seu perfil. Peça à coordenação para vincular suas turmas.</div>';
      return;
    }
    var atual = $('f-turma').value;
    box.innerHTML = S.turmas.map(function (t) {
      var n = S.alunos.filter(function (a) { return a.turma_id === t.id; }).length;
      return '<button type="button" class="chip" data-turma="' + t.id + '" aria-pressed="' + (String(t.id) === atual) + '">' +
        esc(t.nome) + '<small>' + n + ' aluno' + (n === 1 ? '' : 's') + '</small></button>';
    }).join('');
  }
  $('minhas-turmas').addEventListener('click', function (ev) {
    var b = ev.target.closest('.chip'); if (!b) return;
    var id = b.getAttribute('data-turma');
    $('f-turma').value = ($('f-turma').value === id) ? '' : id;   // clicar de novo limpa o filtro
    $('f-turma').dispatchEvent(new Event('change'));
  });
  $('btn-atualizar').addEventListener('click', function () { iniciarDados(true); });

  function preencherTurmas() {
    var sel = $('f-turma');
    sel.innerHTML = '<option value="">Todas as turmas</option>' +
      S.turmas.map(function (t) { return '<option value="' + t.id + '">' + esc(t.nome) + '</option>'; }).join('');
  }
  function preencherAlunos() {
    var turma = $('f-turma').value;
    var lista = S.alunos.filter(function (a) { return !turma || String(a.turma_id) === turma; });
    $('f-aluno').innerHTML = '<option value="">Todos os alunos</option>' +
      lista.map(function (a) { return '<option value="' + a.id + '">' + esc((a.nome || a.id.slice(0, 8)) + (a.matricula ? ' · ' + a.matricula : '') + (a.ativo === false ? ' (desativado)' : '')) + '</option>'; }).join('');
  }
  var nomeAluno = function (id) {
    var a = S.alunos.find(function (x) { return x.id === id; });
    return a ? (a.nome || 'Aluno') : 'Aluno não identificado';
  };
  var nomeTurma = function (id) {
    var t = S.turmas.find(function (x) { return x.id === id; });
    return t ? t.nome : '—';
  };

  // Filtros comuns à lista e ao contador de alertas
  function aplicarFiltros(q, comStatus) {
    if ($('f-turma').value) q = q.eq('turma_id', Number($('f-turma').value));
    if ($('f-aluno').value) q = q.eq('aluno_id', $('f-aluno').value);
    if (comStatus && $('f-status').value) q = q.eq('status', $('f-status').value);
    if ($('f-de').value) q = q.gte('criada_em', new Date($('f-de').value + 'T00:00:00').toISOString());
    if ($('f-ate').value) q = q.lte('criada_em', new Date($('f-ate').value + 'T23:59:59.999').toISOString());
    return q;
  }
  function contarAlertas() {
    var q = sb.from('mensagens').select('id', { count: 'exact', head: true })
      .eq('origem', 'aluno').in('status', ['bloqueado', 'retido_saida', 'sem_fonte']);
    aplicarFiltros(q, false).then(function (r) {
      $('st-alertas').textContent = (r.error || r.count == null) ? '—' : r.count;
    });
  }

  // ===== Consulta =====
  function buscar(zerar) {
    if (S.carregando) return;
    S.carregando = true;
    if (zerar) { S.pagina = 0; S.rows = []; contarAlertas(); }
    var q = sb.from('mensagens')
      .select('id,sessao,aluno_id,turma_id,pergunta,resposta,status,criada_em', { count: 'exact' })
      .eq('origem', 'aluno');
    q = aplicarFiltros(q, true);
    q = q.order('criada_em', { ascending: $('f-ordem').value === 'asc' })
         .range(S.pagina * PAGINA, S.pagina * PAGINA + PAGINA - 1);
    q.then(function (r) {
      S.carregando = false;
      if (r.error) {
        $('lista').innerHTML = '<p class="empty">Não foi possível carregar as mensagens: ' + esc(r.error.message) + '</p>';
        return;
      }
      S.rows = S.rows.concat(r.data || []);
      S.total = r.count == null ? S.rows.length : r.count;
      S.pagina += 1;
      desenhar();
    });
  }

  function visiveis() {
    var termo = $('f-busca').value.trim().toLowerCase();
    if (!termo) return S.rows;
    return S.rows.filter(function (m) {
      return ((m.pergunta || '') + ' ' + (m.resposta || '')).toLowerCase().indexOf(termo) !== -1;
    });
  }

  function desenhar() {
    var v = visiveis();
    $('st-perguntas').textContent = S.total;
    var resumo = '<strong>' + S.total + '</strong> mensagem(ns) no filtro';
    if (v.length !== S.rows.length) resumo += ' · <strong>' + v.length + '</strong> com o texto buscado';
    $('resumo').innerHTML = resumo + ' · ' + S.rows.length + ' carregada(s)';

    if (!v.length) {
      $('lista').innerHTML = '<p class="empty">Nenhuma mensagem encontrada com esses filtros.</p>';
    } else {
      $('lista').innerHTML = v.map(function (m) {
        var longo = (m.resposta || '').length > 420;
        return '<article class="card">' +
          '<header><span class="who">' + esc(nomeAluno(m.aluno_id)) + '</span>' +
          '<span>Turma ' + esc(nomeTurma(m.turma_id)) + '</span>' +
          '<time datetime="' + esc(m.criada_em) + '">' + esc(quando(m.criada_em)) + '</time>' +
          '<span class="badge s-' + esc(m.status) + '">' + esc(STATUS[m.status] || m.status || '—') + '</span></header>' +
          '<span class="lbl">Pergunta</span><p class="q">' + esc(m.pergunta) + '</p>' +
          '<span class="lbl">Resposta do assistente</span>' +
          '<div class="txt' + (longo ? ' clamp' : '') + '">' + rich(m.resposta) + '</div>' +
          (longo ? '<button type="button" class="more" aria-expanded="false">Ver tudo</button>' : '') +
          '</article>';
      }).join('');
    }
    $('btn-mais').hidden = S.rows.length >= S.total;
  }

  // ===== Eventos =====
  $('lista').addEventListener('click', function (ev) {
    var b = ev.target.closest('.more'); if (!b) return;
    var txt = b.previousElementSibling;
    var aberto = txt.classList.toggle('clamp') === false;
    b.textContent = aberto ? 'Ver menos' : 'Ver tudo';
    b.setAttribute('aria-expanded', aberto ? 'true' : 'false');
  });
  $('f-turma').addEventListener('change', function () { preencherAlunos(); desenharChips(); buscar(true); });
  ['f-aluno', 'f-status', 'f-ordem', 'f-de', 'f-ate'].forEach(function (id) {
    $(id).addEventListener('change', function () { buscar(true); });
  });
  $('f-busca').addEventListener('input', desenhar);
  $('btn-mais').addEventListener('click', function () { buscar(false); });

  $('btn-csv').addEventListener('click', function () {
    var cel = function (s) { return '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; };
    var linhas = [['data', 'turma', 'aluno', 'situacao', 'pergunta', 'resposta'].join(',')];
    visiveis().forEach(function (m) {
      linhas.push([cel(quando(m.criada_em)), cel(nomeTurma(m.turma_id)), cel(nomeAluno(m.aluno_id)),
        cel(STATUS[m.status] || m.status), cel(m.pergunta), cel(m.resposta)].join(','));
    });
    var blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'conversas-resenha-club.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });


  Auth.exigir(['professor'], iniciar);
})();
