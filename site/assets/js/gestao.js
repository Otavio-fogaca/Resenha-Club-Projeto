/* Gestão da escola */
(function () {
  var C = window.RESENHA, $ = U.$, esc = U.esc, norm = U.norm;
  var API_URL = C.API_ADMIN;
  var LOTE = 20;           // contas por chamada
  var ALFABETO = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var AC = { livros: [], timer: null, enviando: false };
  var API_ACERVO = C.API_ACERVO || String(C.API_ADMIN).replace(/\/admin\/?$/, '/acervo');
  var MAX_MB = 15;       // limite do envio (o n8n também tem um limite de corpo)
  var S = { turmas: [], alunos: [], profs: [], vinc: {}, previa: null, ocupado: false };
  var sb = null;

  function aviso(msg, tipo) {
    $('aviso').innerHTML = msg ? '<div class="' + (tipo === 'erro' ? 'erro' : tipo === 'aviso' ? 'warn-box' : 'ok-box') + '">' + esc(msg) + '</div>' : '';
  }
  function iniciar(cliente, perfil, user) {
    sb = cliente;
    $('quem').textContent = perfil.nome || user.email;
    U.avatar(perfil.nome || user.email);
    mudarAba('alunos');
    carregar();
  }
  $('btn-sair').addEventListener('click', function () {
    $('c-texto').value = ''; $('c-previa').innerHTML = ''; $('c-resultado').innerHTML = '';
    Auth.sair();
  });

  // ===== Dados (lidos pelo Supabase; o RLS limita à escola) =====
  function carregar() {
    return Promise.all([
      sb.from('turmas').select('id,nome,ano_letivo').order('nome').range(0, 999),
      sb.from('perfis').select('id,papel,nome,turma_id,matricula,ativo,precisa_trocar_senha').in('papel', ['aluno', 'professor']).order('nome').range(0, 4999),
      sb.from('professor_turmas').select('professor_id,turma_id').range(0, 4999)
    ]).then(function (res) {
      if (res[0].error || res[1].error) {
        aviso('Não foi possível carregar os dados: ' + (res[0].error || res[1].error).message, 'erro'); return;
      }
      S.turmas = res[0].data || [];
      var perfis = res[1].data || [];
      S.alunos = perfis.filter(function (p) { return p.papel === 'aluno'; });
      S.profs = perfis.filter(function (p) { return p.papel === 'professor'; });
      S.vinc = {};
      (res[2].data || []).forEach(function (v) { (S.vinc[v.professor_id] = S.vinc[v.professor_id] || []).push(v.turma_id); });
      if (res[2].error) aviso('Não foi possível ler os vínculos professor × turma: ' + res[2].error.message, 'aviso');
      preencherTurmas(); desenharAlunos(); desenharProfs(); desenharTurmas(); estatisticas();
      if (!linhasPreenchidas()) desenharLinhas();
    });
  }
  function estatisticas() {
    $('st-alunos').textContent = S.alunos.filter(function (a) { return a.ativo !== false; }).length;
    $('st-profs').textContent = S.profs.length;
    $('st-turmas').textContent = S.turmas.length;
    $('st-prov').textContent = S.alunos.concat(S.profs).filter(function (p) { return p.precisa_trocar_senha && p.ativo !== false; }).length;
  }
  var nomeTurma = function (id) {
    var t = S.turmas.find(function (x) { return x.id === id; });
    return t ? t.nome : '—';
  };
  function preencherTurmas() {
    var atual = $('a-turma').value;
    $('a-turma').innerHTML = '<option value="">Todas</option>' +
      S.turmas.map(function (t) { return '<option value="' + t.id + '">' + esc(t.nome) + '</option>'; }).join('');
    $('a-turma').value = atual;
  }

  // ===== Abas =====
  function mudarAba(nome) {
    ['alunos', 'professores', 'turmas', 'criar', 'acervo'].forEach(function (a) { $('aba-' + a).hidden = (a !== nome); });
    Array.prototype.forEach.call($('abas').querySelectorAll('button'), function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-aba') === nome ? 'true' : 'false');
    });
    aviso('');
    $('crumb').textContent = { alunos: 'Alunos', professores: 'Professores', turmas: 'Turmas', criar: 'Criar contas', acervo: 'Acervo' }[nome] || '';
    if (nome === 'acervo') { previaNome(); carregarAcervo(); } else { clearTimeout(AC.timer); }
    if (nome === 'criar') { ajuda(); if (!$('c-linhas').firstChild || !linhasPreenchidas()) desenharLinhas(); }
  }
  $('abas').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-aba]'); if (b) mudarAba(b.getAttribute('data-aba'));
  });

  // ===== Listas =====
  function pill(p) {
    if (p.ativo === false) return '<span class="pill p-off">Desativado</span>';
    if (p.precisa_trocar_senha) return '<span class="pill p-tmp">Senha provisória</span>';
    return '<span class="pill p-on">Ativo</span>';
  }
  function acoes(p) {
    return '<div class="acts">' +
      '<button type="button" data-ac="senha" data-id="' + esc(p.id) + '">Nova senha</button>' +
      '<button type="button" data-ac="ativo" data-id="' + esc(p.id) + '" data-v="' + (p.ativo === false ? '1' : '0') + '">' +
      (p.ativo === false ? 'Reativar' : 'Desativar') + '</button></div>';
  }
  function desenharAlunos() {
    var turma = $('a-turma').value, termo = norm($('a-busca').value.trim());
    var v = S.alunos.filter(function (a) {
      return (!turma || String(a.turma_id) === turma) && (!termo || norm(a.nome + ' ' + a.matricula).indexOf(termo) !== -1);
    });
    $('a-resumo').innerHTML = '<strong>' + v.length + '</strong> de ' + S.alunos.length + ' aluno(s)';
    $('a-lista').innerHTML = v.length ? v.map(function (a) {
      return '<div class="item"><div class="grow"><div class="nm">' + esc(a.nome) + '</div><div class="sub">Matrícula ' +
        esc(a.matricula || '—') + ' · Turma ' + esc(nomeTurma(a.turma_id)) + '</div></div>' + pill(a) + acoes(a) + '</div>';
    }).join('') : '<p class="empty">Nenhum aluno encontrado.</p>';
  }
  function desenharProfs() {
    $('p-resumo').innerHTML = '<strong>' + S.profs.length + '</strong> professor(es)';
    $('p-lista').innerHTML = S.profs.length ? S.profs.map(function (p) {
      var ts = (S.vinc[p.id] || []).map(nomeTurma).join(', ') || 'nenhuma turma vinculada';
      return '<div class="item"><div class="grow"><div class="nm">' + esc(p.nome) + '</div><div class="sub">Turmas: ' + esc(ts) + '</div></div>' +
        pill(p) + acoes(p) + '</div>';
    }).join('') : '<p class="empty">Nenhum professor cadastrado.</p>';
  }
  function desenharTurmas() {
    $('t-lista').innerHTML = S.turmas.length ? S.turmas.map(function (t) {
      var n = S.alunos.filter(function (a) { return a.turma_id === t.id; }).length;
      return '<div class="item"><div class="grow"><div class="nm">' + esc(t.nome) + '</div><div class="sub">' +
        (t.ano_letivo ? 'Ano letivo ' + esc(t.ano_letivo) + ' · ' : '') + n + ' aluno(s)</div></div></div>';
    }).join('') : '<p class="empty">Nenhuma turma criada ainda.</p>';
  }
  $('a-turma').addEventListener('change', desenharAlunos);
  $('a-busca').addEventListener('input', desenharAlunos);

  // ===== Chamadas à API de administração (n8n) =====
  function api(corpo) {
    return sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) { throw new Error('Sessão expirada. Entre novamente.'); }
      return fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + s.access_token },
        body: JSON.stringify(corpo)
      });
    }).then(function (resp) {
      if (resp.status === 401 || resp.status === 403) throw new Error('Sem permissão ou sessão expirada. Entre novamente.');
      return resp.json().catch(function () { throw new Error('Resposta inválida do servidor (status ' + resp.status + ').'); });
    });
  }
  function ocupar(v) {
    S.ocupado = v;
    ['btn-criar', 'btn-conferir', 'btn-turma'].forEach(function (id) { $(id).disabled = v || (id === 'btn-criar' && !S.previa); });
  }

  function gerarSenha() {
    var out = '', lim = 256 - (256 % ALFABETO.length), b = new Uint8Array(32), i = 0;
    while (out.length < 10) {
      if (i === 0 || i >= b.length) { crypto.getRandomValues(b); i = 0; }
      if (b[i] < lim) out += ALFABETO.charAt(b[i] % ALFABETO.length);
      i++;
    }
    return out;
  }

  // ===== Turmas =====
  $('form-turma').addEventListener('submit', function (ev) {
    ev.preventDefault(); if (S.ocupado) return;
    aviso(''); ocupar(true);
    api({ acao: 'criar_turma', nome: $('t-nome').value.trim(), ano_letivo: $('t-ano').value || null }).then(function (r) {
      ocupar(false);
      if (!r.ok) { aviso((r.erros || ['Não foi possível criar a turma.']).join(' '), 'erro'); return; }
      aviso('Turma ' + r.turma.nome + ' criada.');
      $('t-nome').value = ''; carregar();
    }).catch(function (e) { ocupar(false); aviso(e.message, 'erro'); });
  });

  // ===== Ativar/desativar e nova senha =====
  var acharPerfil = function (id) {
    return S.alunos.concat(S.profs).find(function (p) { return p.id === id; });
  };
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-ac]'); if (!b || S.ocupado) return;
    var p = acharPerfil(b.getAttribute('data-id')); if (!p) return;
    aviso('');
    if (b.getAttribute('data-ac') === 'ativo') {
      var ativar = b.getAttribute('data-v') === '1';
      if (!ativar && !confirm('Desativar o acesso de ' + p.nome + '? A pessoa não conseguirá mais entrar.')) return;
      ocupar(true);
      api({ acao: 'definir_ativo', usuario_id: p.id, ativo: ativar }).then(function (r) {
        ocupar(false);
        if (!r.ok) { aviso((r.erros || ['Falhou.']).join(' '), 'erro'); return; }
        aviso(p.nome + (ativar ? ' reativado(a).' : ' desativado(a).')); carregar();
      }).catch(function (e) { ocupar(false); aviso(e.message, 'erro'); });
    } else {
      if (!confirm('Gerar uma nova senha para ' + p.nome + '?')) return;
      var senha = gerarSenha(); ocupar(true);
      api({ acao: 'redefinir_senha', usuario_id: p.id, senha: senha }).then(function (r) {
        ocupar(false);
        if (!r.ok) { aviso((r.erros || ['Falhou.']).join(' '), 'erro'); return; }
        abrirDialogo('Nova senha de ' + p.nome,
          (p.matricula ? 'Matrícula: <strong>' + esc(p.matricula) + '</strong><br>' : '') +
          'Senha provisória:<br><span class="big">' + esc(senha) + '</span>' +
          '<p class="help">Ela aparece só agora. Anote e entregue à pessoa.</p>',
          (p.matricula ? 'Matrícula: ' + p.matricula + '\n' : '') + 'Senha: ' + senha);
        carregar();
      }).catch(function (e) { ocupar(false); aviso(e.message, 'erro'); });
    }
  });

  var textoCopia = '';
  function abrirDialogo(titulo, html, copia) {
    $('dlg-titulo').textContent = titulo; $('dlg-corpo').innerHTML = html; textoCopia = copia;
    $('dlg-copiar').textContent = 'Copiar';
    if ($('dlg').showModal) $('dlg').showModal(); else $('dlg').setAttribute('open', '');
  }
  $('dlg-fechar').addEventListener('click', function () {
    $('dlg-corpo').innerHTML = ''; textoCopia = '';
    if ($('dlg').close) $('dlg').close(); else $('dlg').removeAttribute('open');
  });
  $('dlg').addEventListener('close', function () { $('dlg-corpo').innerHTML = ''; textoCopia = ''; });
  $('dlg-copiar').addEventListener('click', function () {
    if (navigator.clipboard) navigator.clipboard.writeText(textoCopia).then(function () { $('dlg-copiar').textContent = 'Copiado'; });
  });


  // ===== Acervo (envio de livros para a pasta do Drive; o WF1 indexa sozinho) =====
  function slugAc(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function nomeArquivo() { var d = slugAc($('ac-disc').value), t = slugAc($('ac-tit').value); return d && t ? d + '__' + t + '.pdf' : ''; }
  function previaNome() {
    var n = nomeArquivo();
    $('ac-nome').innerHTML = n ? 'Será salvo como <code>' + esc(n) + '</code>' : 'O nome do arquivo é montado sozinho a partir da disciplina e do título.';
  }
  $('ac-disc').addEventListener('input', previaNome);
  $('ac-tit').addEventListener('input', previaNome);

  function chamarAcervo(fd) {
    return sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) throw new Error('Sessão expirada. Entre novamente.');
      return fetch(API_ACERVO, { method: 'POST', headers: { 'Authorization': 'Bearer ' + s.access_token }, body: fd });
    }).then(function (resp) {
      if (resp.status === 401 || resp.status === 403) throw new Error('Sem permissão ou sessão expirada. Entre novamente.');
      if (resp.status === 413) throw new Error('Arquivo grande demais para o servidor.');
      return resp.json().then(function (j) { j._status = resp.status; return j; },
        function () { throw new Error('Resposta inválida do servidor (status ' + resp.status + ').'); });
    });
  }
  var STATUS_AC = { pronto: ['p-on', 'Pronto'], indexando: ['p-tmp', 'Indexando…'], atencao: ['p-off', 'Verificar'] };
  function carregarAcervo() {
    clearTimeout(AC.timer);
    var fd = new FormData(); fd.append('acao', 'listar');
    return chamarAcervo(fd).then(function (j) {
      if (!j.ok) throw new Error(j.erro || 'Não foi possível listar o acervo.');
      AC.livros = j.livros || []; desenharAcervo();
      if (!$('aba-acervo').hidden && AC.livros.some(function (l) { return l.status === 'indexando'; })) {
        AC.timer = setTimeout(carregarAcervo, 20000);
      }
    }).catch(function (e) {
      $('ac-lista').innerHTML = '<p class="empty">Não foi possível carregar o acervo: ' + esc(e.message) + '</p>';
    });
  }
  function desenharAcervo() {
    var n = AC.livros.length, prontos = AC.livros.filter(function (l) { return l.status === 'pronto'; }).length;
    $('ac-resumo').innerHTML = '<strong>' + n + '</strong> livro(s) no acervo · <strong>' + prontos + '</strong> pronto(s)';
    var discs = {}; AC.livros.forEach(function (l) { discs[l.disciplina] = 1; });
    $('ac-discs').innerHTML = Object.keys(discs).sort().map(function (d) { return '<option value="' + esc(d) + '">'; }).join('');
    $('ac-lista').innerHTML = n ? AC.livros.map(function (l) {
      var st = STATUS_AC[l.status] || STATUS_AC.indexando;
      var sub = esc(l.disciplina) + (l.paginas ? ' · ' + l.paginas + ' página(s) indexada(s)' : '') + (l.enviado_em ? ' · enviado ' + esc(U.quando(l.enviado_em)) : '') +
        (l.status === 'atencao' ? ' · sem texto ou falha na leitura (veja o e-mail de alerta)' : '');
      return '<div class="item"><div class="grow"><div class="nm">' + esc(l.titulo) + '</div><div class="sub">' + sub + '</div></div>' +
        '<span class="pill ' + st[0] + '">' + st[1] + '</span></div>';
    }).join('') : '<p class="empty">Nenhum livro no acervo ainda.</p>';
  }
  $('btn-ac-atualizar').addEventListener('click', carregarAcervo);
  $('btn-enviar-livro').addEventListener('click', function () {
    if (AC.enviando) return;
    var arq = $('ac-arq').files[0], nome = nomeArquivo();
    if (!$('ac-disc').value.trim() || !$('ac-tit').value.trim() || !nome) { aviso('Preencha a disciplina e o título do livro.', 'aviso'); return; }
    if (!arq) { aviso('Escolha o arquivo PDF.', 'aviso'); return; }
    if (!(arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name))) { aviso('O arquivo precisa ser um PDF.', 'aviso'); return; }
    if (arq.size > MAX_MB * 1048576) { aviso('O arquivo tem ' + (arq.size / 1048576).toFixed(1) + ' MB; o limite é ' + MAX_MB + ' MB.', 'aviso'); return; }
    if (AC.livros.some(function (l) { return String(l.arquivo).toLowerCase() === nome; })) { aviso('Já existe um livro com esse nome no acervo (' + nome + ').', 'aviso'); return; }
    AC.enviando = true; $('btn-enviar-livro').disabled = true; $('btn-enviar-livro').textContent = 'Enviando…'; aviso('');
    var fd = new FormData();
    fd.append('acao', 'enviar'); fd.append('disciplina', $('ac-disc').value.trim()); fd.append('titulo', $('ac-tit').value.trim());
    fd.append('arquivo', arq, nome);
    chamarAcervo(fd).then(function (j) {
      if (!j.ok) throw new Error(j.erro || 'Falha no envio.');
      aviso('Livro enviado (' + j.arquivo + '). A indexação começa em cerca de 1 minuto; o status aparece abaixo.', 'ok');
      $('ac-disc').value = ''; $('ac-tit').value = ''; $('ac-arq').value = ''; previaNome();
      return carregarAcervo();
    }).catch(function (e) { aviso(e.message, 'erro'); })
      .then(function () { AC.enviando = false; $('btn-enviar-livro').disabled = false; $('btn-enviar-livro').textContent = 'Enviar livro'; });
  });

  // ===== Criar contas =====
  function ajuda() {
    $('c-ajuda').textContent = $('c-papel').value === 'aluno'
      ? 'Preencha matrícula, nome e turma de cada aluno. A turma deve existir (veja a aba Turmas). Enter na última linha adiciona outra pessoa.'
      : 'Preencha e-mail e nome e marque as turmas de cada professor. Enter na última linha adiciona outra pessoa.';
  }
  $('c-papel').addEventListener('change', function () { ajuda(); limparPrevia(); desenharLinhas(); });
  function limparPrevia() { S.previa = null; $('c-previa').innerHTML = ''; $('btn-criar').disabled = true; }
  $('btn-limpar').addEventListener('click', function () { $('c-texto').value = ''; limparPrevia(); $('c-resultado').innerHTML = ''; desenharLinhas(); });

  // ----- campos por pessoa (o sistema monta o texto "a;b;c" por baixo)
  var limpo = function (s) { return String(s || '').replace(/[;\t\r\n|]+/g, ' ').trim(); };
  function linhaHtml(papel, v) {
    v = v || {};
    var ts = S.turmas.map(function (t) { return t.nome; });
    if (papel === 'aluno') {
      if (v.turma && ts.indexOf(v.turma) === -1) ts.push(v.turma);
      return '<div class="lin" data-papel="aluno">' +
        '<input class="f-id" placeholder="Matrícula (ex.: 2026001)" aria-label="Matrícula" autocomplete="off" value="' + esc(v.id || '') + '">' +
        '<input class="f-nome" placeholder="Nome completo" aria-label="Nome" autocomplete="off" value="' + esc(v.nome || '') + '">' +
        '<select class="f-turma" aria-label="Turma"><option value="">Turma…</option>' +
        ts.map(function (n) { return '<option' + (n === v.turma ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="rm" aria-label="Remover pessoa" title="Remover">×</button></div>';
    }
    var marc = v.turmas || [];
    marc.forEach(function (n) { if (ts.indexOf(n) === -1) ts.push(n); });
    return '<div class="lin" data-papel="professor">' +
      '<input class="f-id" type="email" placeholder="E-mail" aria-label="E-mail" autocomplete="off" value="' + esc(v.id || '') + '">' +
      '<input class="f-nome" placeholder="Nome completo" aria-label="Nome" autocomplete="off" value="' + esc(v.nome || '') + '">' +
      '<div class="f-turmas" role="group" aria-label="Turmas">' +
      (ts.length ? ts.map(function (n) {
        return '<label class="tk"><input type="checkbox" value="' + esc(n) + '"' + (marc.indexOf(n) !== -1 ? ' checked' : '') + '> ' + esc(n) + '</label>';
      }).join('') : '<span class="sem">Nenhuma turma criada ainda</span>') + '</div>' +
      '<button type="button" class="rm" aria-label="Remover pessoa" title="Remover">×</button></div>';
  }
  function addLinha(v, foco) {
    var d = document.createElement('div');
    d.innerHTML = linhaHtml($('c-papel').value, v);
    var el = d.firstChild;
    $('c-linhas').appendChild(el);
    if (foco) el.querySelector('input').focus();
  }
  function desenharLinhas() {
    $('c-linhas').innerHTML = '';
    for (var i = 0; i < 3; i++) addLinha();
  }
  function textosDasLinhas() {
    var out = [];
    Array.prototype.forEach.call($('c-linhas').querySelectorAll('.lin'), function (el) {
      var id = limpo(el.querySelector('.f-id').value), nome = limpo(el.querySelector('.f-nome').value), tu;
      if (el.getAttribute('data-papel') === 'aluno') tu = limpo(el.querySelector('.f-turma').value);
      else tu = Array.prototype.map.call(el.querySelectorAll('.f-turmas input:checked'), function (x) { return limpo(x.value); }).join('|');
      if (id || nome || tu) out.push(id + ' ; ' + nome + ' ; ' + tu);
    });
    return out;
  }
  function linhasPreenchidas() { return textosDasLinhas().length > 0; }
  $('btn-add').addEventListener('click', function () { addLinha(null, true); limparPrevia(); });
  $('c-linhas').addEventListener('click', function (ev) {
    var b = ev.target.closest('.rm'); if (!b) return;
    b.closest('.lin').remove();
    if (!$('c-linhas').firstChild) addLinha();
    limparPrevia();
  });
  $('c-linhas').addEventListener('input', limparPrevia);
  $('c-linhas').addEventListener('change', limparPrevia);
  $('c-linhas').addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT' || ev.target.type === 'checkbox') return;
    ev.preventDefault();
    var lin = ev.target.closest('.lin');
    if (!lin.nextElementSibling) addLinha(null, true);
    else lin.nextElementSibling.querySelector('input').focus();
  });
  $('btn-importar').addEventListener('click', function () {
    var papel = $('c-papel').value, linhas = $('c-texto').value.split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (linhas.length && /^(matr[ií]cula|e-?mail)$/i.test(dividir(linhas[0])[0])) linhas.shift();
    if (!linhas.length) return;
    if (!linhasPreenchidas()) $('c-linhas').innerHTML = '';
    linhas.forEach(function (l) {
      var c = dividir(l);
      addLinha(papel === 'aluno'
        ? { id: c[0], nome: c[1], turma: c[2] }
        : { id: c[0], nome: c[1], turmas: (c[2] || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean) });
    });
    $('c-texto').value = ''; limparPrevia();
    $('c-linhas').parentNode.querySelector('details.lote').open = false;
  });

  function dividir(linha) {
    var sep = linha.indexOf('\t') !== -1 ? '\t' : (linha.indexOf(';') !== -1 ? ';' : ',');
    return linha.split(sep).map(function (x) { return x.trim().replace(/^"|"$/g, '').trim(); });
  }
  $('btn-conferir').addEventListener('click', function () {
    var papel = $('c-papel').value, linhas = textosDasLinhas();
    $('c-resultado').innerHTML = ''; aviso('');
    if (linhas.length && /^(matr[ií]cula|e-?mail)$/i.test(dividir(linhas[0])[0])) linhas.shift();
    var porNome = {};
    S.turmas.forEach(function (t) { porNome[norm(t.nome).trim()] = t; });
    var vistos = {}, itens = [], erros = 0;
    var logins = {};
    S.alunos.forEach(function (a) { if (a.matricula) logins[String(a.matricula).toLowerCase()] = 1; });
    linhas.forEach(function (l, i) {
      var c = dividir(l), e = [], it;
      if (papel === 'aluno') {
        var mat = (c[0] || '').toLowerCase(), t = porNome[norm(c[2]).trim()];
        if (!/^[a-z0-9._-]{3,30}$/.test(mat)) e.push('matrícula inválida');
        if (!c[1]) e.push('nome vazio');
        if (!t) e.push('turma "' + (c[2] || '') + '" não existe');
        if (logins[mat]) e.push('matrícula já cadastrada');
        if (vistos[mat]) e.push('matrícula repetida na lista');
        vistos[mat] = 1;
        it = { papel: 'aluno', login: mat, matricula: mat, nome: c[1] || '', turma: t ? t.nome : (c[2] || ''), erros: e };
      } else {
        var em = (c[0] || '').toLowerCase();
        var ts = (c[2] || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) e.push('e-mail inválido');
        if (!c[1]) e.push('nome vazio');
        ts.forEach(function (x) { if (!porNome[norm(x).trim()]) e.push('turma "' + x + '" não existe'); });
        if (vistos[em]) e.push('e-mail repetido na lista');
        vistos[em] = 1;
        it = { papel: 'professor', login: em, email: em, nome: c[1] || '', turma: ts.join(' | '), turmas: ts, erros: e };
      }
      it.linha = i + 1; it.senha = gerarSenha();
      if (it.erros.length) erros++;
      itens.push(it);
    });
    if (!itens.length) { $('c-previa').innerHTML = '<div class="warn-box">Nada para conferir. Preencha ao menos uma pessoa.</div>'; return; }
    if (itens.length > 500) { $('c-previa').innerHTML = '<div class="msg-error">Máximo de 500 pessoas por vez.</div>'; return; }
    var ok = itens.length - erros;
    $('c-previa').innerHTML = '<div class="box"><p><strong>' + itens.length + '</strong> linha(s): <strong>' + ok + '</strong> válida(s)' +
      (erros ? ', <strong>' + erros + '</strong> com problema (serão ignoradas)' : '') + '.</p><table><thead><tr><th>#</th><th>Login</th><th>Nome</th><th>' +
      (papel === 'aluno' ? 'Turma' : 'Turmas') + '</th><th>Situação</th></tr></thead><tbody>' +
      itens.map(function (it) {
        return '<tr><td>' + it.linha + '</td><td>' + esc(it.login) + '</td><td>' + esc(it.nome) + '</td><td>' + esc(it.turma) + '</td>' +
          (it.erros.length ? '<td class="err">' + esc(it.erros.join('; ')) + '</td>' : '<td>OK</td>') + '</tr>';
      }).join('') + '</tbody></table></div>';
    S.previa = ok ? itens.filter(function (it) { return !it.erros.length; }) : null;
    $('btn-criar').disabled = !S.previa;
    $('btn-criar').textContent = ok ? 'Criar ' + ok + ' conta(s)' : 'Criar contas';
  });

  $('btn-criar').addEventListener('click', function () {
    if (S.ocupado || !S.previa) return;
    var itens = S.previa, total = itens.length, feitos = [], i = 0;
    ocupar(true); aviso('');
    $('c-resultado').innerHTML = '<div class="warn-box" id="prog">Criando contas… 0 de ' + total + '</div>';
    function proximo() {
      if (i >= total) return fim();
      var lote = itens.slice(i, i + LOTE);
      api({ acao: 'criar_usuarios', usuarios: lote.map(function (it) {
        return it.papel === 'aluno'
          ? { papel: 'aluno', nome: it.nome, matricula: it.matricula, turma: it.turma, senha: it.senha }
          : { papel: 'professor', nome: it.nome, email: it.email, turmas: it.turmas, senha: it.senha };
      }) }).then(function (r) {
        if (!r.resultados) {
          feitos = feitos.concat(lote.map(function (it) { return { it: it, ok: false, erro: (r.erros || ['Falha no envio.']).join(' ') }; }));
        } else {
          r.resultados.forEach(function (x) {
            feitos.push({ it: lote[x.linha - 1], ok: x.ok, erro: x.erro });
          });
        }
        i += LOTE; $('prog').textContent = 'Criando contas… ' + Math.min(i, total) + ' de ' + total;
        proximo();
      }).catch(function (e) {
        feitos = feitos.concat(lote.map(function (it) { return { it: it, ok: false, erro: e.message }; }));
        i = total; fim(e.message);
      });
    }
    function fim() {
      ocupar(false); S.previa = null; $('btn-criar').disabled = true; $('btn-criar').textContent = 'Criar contas'; $('c-texto').value = ''; $('c-previa').innerHTML = ''; desenharLinhas();
      folha(feitos); carregar();
    }
    proximo();
  });

  function folha(feitos) {
    var ok = feitos.filter(function (f) { return f.ok; }), falhas = feitos.filter(function (f) { return !f.ok; });
    var aluno = feitos.length && feitos[0].it.papel === 'aluno';
    var h = '<div class="box"><p class="no-print"><strong>' + ok.length + '</strong> conta(s) criada(s)' +
      (falhas.length ? ' e <strong>' + falhas.length + '</strong> com falha' : '') + '.</p>';
    if (ok.length) {
      h += '<div class="warn-box no-print">Imprima ou baixe esta folha agora: as senhas não ficam guardadas em nenhum lugar.</div>' +
        '<h2 style="font-size:18px">Acessos · Resenha Club</h2><table><thead><tr><th>Nome</th><th>' + (aluno ? 'Turma' : 'Turmas') + '</th><th>' +
        (aluno ? 'Matrícula' : 'E-mail') + '</th><th>Senha provisória</th></tr></thead><tbody>' +
        ok.map(function (f) {
          return '<tr><td>' + esc(f.it.nome) + '</td><td>' + esc(f.it.turma) + '</td><td>' + esc(f.it.login) + '</td><td class="pw">' + esc(f.it.senha) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="bar no-print"><button type="button" class="primary" id="btn-imprimir">Imprimir</button><button type="button" id="btn-baixar">Baixar CSV</button></div>';
    }
    if (falhas.length) {
      h += '<h3 class="no-print" style="font-size:16px;margin-top:16px">Não criadas</h3><table class="no-print"><tbody>' +
        falhas.map(function (f) { return '<tr><td>' + esc(f.it.login) + '</td><td>' + esc(f.it.nome) + '</td><td class="err">' + esc(f.erro || 'Falha') + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    $('c-resultado').innerHTML = h + '</div>';
    if (ok.length) {
      $('btn-imprimir').onclick = function () { window.print(); };
      $('btn-baixar').onclick = function () {
        var cel = function (s) { s = String(s == null ? '' : s); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
        var linhas = [['nome', 'turma', aluno ? 'matricula' : 'email', 'senha_provisoria'].join(',')];
        ok.forEach(function (f) { linhas.push([cel(f.it.nome), cel(f.it.turma), cel(f.it.login), cel(f.it.senha)].join(',')); });
        var blob = new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'acessos-resenha-club.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      };
    }
  }


  Auth.exigir(['admin'], iniciar);
})();
