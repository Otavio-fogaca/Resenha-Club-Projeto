/* Sessão, login e guarda por papel. Todas as páginas usam este arquivo. */
window.Auth = (function () {
  var C = window.RESENHA || {};
  var DESTINO = { aluno: 'aluno/', professor: 'professor/', admin: 'escola/' };
  var RAIZ = new URL('../../', document.currentScript.src).href;   // pasta raiz do site
  var sb = null;

  function configurado() {
    return !!window.supabase && !!C.SUPABASE_KEY && C.SUPABASE_KEY.indexOf('COLE_') !== 0;
  }
  function client() {
    if (!sb) sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
    return sb;
  }
  // Aluno digita só a matrícula; quem tem e-mail completo (professor, admin) também funciona.
  function loginParaEmail(v) {
    v = String(v || '').trim().toLowerCase();
    return v.indexOf('@') === -1 ? v + '@' + C.DOMINIO_LOGIN : v;
  }
  function paraLogin(sufixo) { location.replace(RAIZ + 'index.html' + (sufixo || '')); }
  function paraPapel(papel) { location.replace(RAIZ + DESTINO[papel]); }

  function entrar(login, senha) {
    return client().auth.signInWithPassword({ email: loginParaEmail(login), password: senha });
  }
  function sair() {
    return client().auth.signOut().then(function () { paraLogin(''); });
  }

  // Descobre em que pé está a sessão atual.
  function resolver() {
    var c = client();
    return c.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (!s) return { estado: 'sem_sessao' };
      var user = s.user;
      return c.from('perfis').select('id,papel,nome,ativo,precisa_trocar_senha').eq('id', user.id).maybeSingle().then(function (p) {
        if (p.error) return { estado: 'erro', user: user };
        var d = p.data;
        if (!d || !DESTINO[d.papel]) return { estado: 'perfil', user: user };
        if (d.ativo === false) return { estado: 'desativado', user: user, perfil: d };
        if (d.precisa_trocar_senha) return { estado: 'troca', user: user, perfil: d };
        return { estado: 'ok', user: user, perfil: d };
      });
    }).catch(function () { return { estado: 'erro' }; });
  }

  // Guarda de página: só segue se houver sessão válida de um dos papéis permitidos.
  function exigir(papeis, aoLiberar) {
    resolver().then(function (r) {
      if (r.estado === 'ok') {
        if (papeis.indexOf(r.perfil.papel) === -1) { paraPapel(r.perfil.papel); return; }
        Array.prototype.forEach.call(document.querySelectorAll('[data-guard]'), function (e) { e.hidden = false; });
        aoLiberar(client(), r.perfil, r.user);
        return;
      }
      if (r.estado === 'sem_sessao') { paraLogin(''); return; }
      if (r.estado === 'troca') { paraLogin('?troca=1'); return; }
      if (r.estado === 'erro') { paraLogin('?erro=rede'); return; }
      client().auth.signOut().then(function () { paraLogin('?erro=' + r.estado); });   // desativado / perfil
    });
  }

  return { configurado: configurado, client: client, entrar: entrar, sair: sair, resolver: resolver,
           exigir: exigir, paraPapel: paraPapel, loginParaEmail: loginParaEmail };
})();
