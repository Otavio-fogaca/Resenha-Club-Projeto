/* Gestão da escola */
(function () {
  var C = window.RESENHA, $ = U.$, esc = U.esc, norm = U.norm;
  var API_URL = C.API_ADMIN;
  var LOTE = 20;           // contas por chamada
  var ALFABETO = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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
      preencherTurmas(); desenharAlunos(); desenharProfs(); desenharTurmas(); estatisticas();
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
    ['alunos', 'professores', 'turmas', 'criar'].forEach(function (a) { $('aba-' + a).hidden = (a !== nome); });
    Array.prototype.forEach.call($('abas').querySelectorAll('button'), function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-aba') === nome ? 'true' : 'false');
    });
    aviso('');
    $('crumb').textContent = { alunos: 'Alunos', professores: 'Professores', turmas: 'Turmas', criar: 'Criar contas' }[nome] || '';
    if (nome === 'criar') ajuda();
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

  // ===== Criar contas =====
  function ajuda() {
    $('c-ajuda').innerHTML = $('c-papel').value === 'aluno'
      ? 'Formato: <code>matrícula ; nome ; turma</code>. Ex.: <code>2026001 ; Ana Souza ; 1A</code>. A turma deve existir (veja a aba Turmas).'
      : 'Formato: <code>e-mail ; nome ; turmas</code>. Separe várias turmas com <code>|</code>. Ex.: <code>marta@escola.com ; Marta Lima ; 1A|2A</code>.';
    $('c-texto').placeholder = $('c-papel').value === 'aluno' ? '2026001 ; Ana Souza ; 1A' : 'marta@escola.com ; Marta Lima ; 1A|2A';
  }
  $('c-papel').addEventListener('change', function () { ajuda(); limparPrevia(); });
  $('c-texto').addEventListener('input', limparPrevia);
  function limparPrevia() { S.previa = null; $('c-previa').innerHTML = ''; $('btn-criar').disabled = true; }
  $('btn-limpar').addEventListener('click', function () { $('c-texto').value = ''; limparPrevia(); $('c-resultado').innerHTML = ''; });

  function dividir(linha) {
    var sep = linha.indexOf('\t') !== -1 ? '\t' : (linha.indexOf(';') !== -1 ? ';' : ',');
    return linha.split(sep).map(function (x) { return x.trim().replace(/^"|"$/g, '').trim(); });
  }
  $('btn-conferir').addEventListener('click', function () {
    var papel = $('c-papel').value, linhas = $('c-texto').value.split(/\r?\n/).filter(function (l) { return l.trim(); });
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
    if (!itens.length) { $('c-previa').innerHTML = '<div class="warn-box">Nada para conferir. Cole ou digite as linhas.</div>'; return; }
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
      ocupar(false); S.previa = null; $('btn-criar').disabled = true; $('btn-criar').textContent = 'Criar contas'; $('c-texto').value = ''; $('c-previa').innerHTML = '';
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
