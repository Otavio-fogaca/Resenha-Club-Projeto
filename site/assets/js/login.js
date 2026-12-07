/* Página de entrada única: login, troca obrigatória de senha e envio para a página do papel. */
(function () {
  var $ = U.$;
  var MSG_URL = {
    desativado: 'Seu acesso está desativado. Fale com a coordenação.',
    perfil: 'Esta conta ainda não tem perfil no sistema. Fale com a coordenação.',
    rede: 'Não foi possível verificar a sua conta agora. Tente de novo.'
  };

  function tela(q) { $('tela-login').hidden = q !== 'login'; $('tela-troca').hidden = q !== 'troca'; }
  function erroLogin(m) { var e = $('erro-login'); e.textContent = m; e.hidden = !m; }
  function erroTroca(m) { var e = $('erro-troca'); e.textContent = m; e.hidden = !m; }

  function tratar(r) {
    if (r.estado === 'ok') { Auth.paraPapel(r.perfil.papel); return; }
    if (r.estado === 'troca') { tela('troca'); $('quem').textContent = (r.perfil && r.perfil.nome) || ''; $('nova1').focus(); return; }
    tela('login');
    if (r.estado === 'desativado' || r.estado === 'perfil') {
      Auth.client().auth.signOut().then(function () { erroLogin(MSG_URL[r.estado]); });
    } else if (r.estado === 'erro') {
      erroLogin(MSG_URL.rede);
    }
  }

  function init() {
    if (!Auth.configurado()) {
      tela('login');
      erroLogin(!window.supabase ? 'Não foi possível carregar a página. Verifique a conexão.'
        : 'Configuração pendente: coloque a chave pública do Supabase em assets/js/config.js.');
      $('btn-entrar').disabled = true;
      return;
    }
    var p = new URLSearchParams(location.search).get('erro');
    Auth.resolver().then(function (r) {
      if (r.estado === 'sem_sessao' && p && MSG_URL[p]) { tela('login'); erroLogin(MSG_URL[p]); return; }
      tratar(r);
    });
  }

  $('form-login').addEventListener('submit', function (ev) {
    ev.preventDefault(); erroLogin('');
    var b = $('btn-entrar'); b.disabled = true; b.textContent = 'Entrando…';
    Auth.entrar($('login').value, $('senha').value).then(function (r) {
      b.disabled = false; b.textContent = 'Entrar';
      if (r.error) {
        erroLogin(r.error.code === 'invalid_credentials' || /invalid/i.test(r.error.message)
          ? 'Matrícula/e-mail ou senha incorretos.' : 'Não foi possível entrar. Tente de novo.');
        return;
      }
      $('senha').value = '';
      Auth.resolver().then(tratar);
    });
  });

  $('form-troca').addEventListener('submit', function (ev) {
    ev.preventDefault(); erroTroca('');
    var a = $('nova1').value, b = $('nova2').value;
    if (a.length < 8) { erroTroca('A senha precisa ter pelo menos 8 caracteres.'); return; }
    if (a !== b) { erroTroca('As duas senhas não são iguais.'); return; }
    var sb = Auth.client(), btn = $('btn-troca'); btn.disabled = true; btn.textContent = 'Salvando…';
    var fim = function () { btn.disabled = false; btn.textContent = 'Salvar e continuar'; };
    sb.auth.updateUser({ password: a }).then(function (r) {
      if (r.error) {
        fim();
        erroTroca(/different|same/i.test(r.error.message) ? 'Escolha uma senha diferente da provisória.'
          : /weak|short|least/i.test(r.error.message) ? 'Senha fraca. Use pelo menos 8 caracteres.'
          : 'Não foi possível trocar a senha. Tente de novo.');
        return;
      }
      sb.rpc('confirmar_troca_senha').then(function (r2) {
        fim();
        if (r2.error) { erroTroca('A senha foi trocada, mas o registro falhou. Saia e entre de novo.'); return; }
        $('nova1').value = ''; $('nova2').value = '';
        Auth.resolver().then(tratar);
      });
    });
  });

  $('btn-sair-troca').addEventListener('click', function () {
    $('nova1').value = ''; $('nova2').value = ''; Auth.sair();
  });

  init();
})();
