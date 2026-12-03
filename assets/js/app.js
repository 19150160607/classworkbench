/* 启动入口 */
(function () {
  'use strict';
  const App = window.App;

  App.studentOptions = function () {
    return App.Store.students().map(s => [s.no, s.no + ' ' + s.name]);
  };
  App.bindGo = function (root) {
    (root || document).querySelectorAll('[data-go]').forEach(btn => {
      btn.onclick = () => App.go(btn.getAttribute('data-go'));
    });
  };
  App.greeting = function () {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 11) return '上午好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  };

  App.Auth.gate(function () { App.boot(); });
})();
