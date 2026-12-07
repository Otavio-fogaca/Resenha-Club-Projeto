/* Funções pequenas usadas por todas as páginas */
window.U = (function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var rich = function (s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); };
  var quando = function (iso) {
    try { return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); }
    catch (e) { return iso; }
  };
  var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
  // Inicial do nome no círculo do menu lateral
  var avatar = function (nome) {
    var a = $('avatar'); if (a) a.textContent = String(nome || '?').trim().charAt(0).toUpperCase() || '?';
  };
  // Menu lateral no celular
  var menu = $('menuBtn'), lateral = $('sidebar');
  if (menu && lateral) {
    menu.addEventListener('click', function () { lateral.classList.toggle('open'); });
    lateral.addEventListener('click', function (ev) { if (ev.target.closest('.nav button')) lateral.classList.remove('open'); });
  }
  return { $: $, esc: esc, rich: rich, quando: quando, norm: norm, avatar: avatar };
})();
