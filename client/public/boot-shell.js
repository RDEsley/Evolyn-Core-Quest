(function () {
  // Se o app não terminar de abrir, mostra um painel simples para recarregar.
  var BOOT_MS = 12000;
  var shown = false;

  function booted() {
    return document.documentElement.classList.contains('evolyn-booted');
  }

  function showRecovery(message) {
    if (shown || booted() || !document.body) return;
    shown = true;
    var shell = document.createElement('div');
    shell.id = 'evolyn-shell-boot';
    shell.className = 'evolyn-shell-boot';
    shell.setAttribute('role', 'alert');
    shell.innerHTML =
      '<div class="evolyn-shell-boot__panel">' +
      '<img src="/brand/app-icon-192.png" alt="" width="56" height="56" />' +
      '<strong>Não foi possível abrir o Evolyn</strong>' +
      '<p></p>' +
      '<button type="button">Recarregar</button>' +
      '</div>';
    shell.querySelector('p').textContent = message;
    shell.querySelector('button').onclick = function () {
      window.location.reload();
    };
    document.body.appendChild(shell);
  }

  var timer = window.setTimeout(function () {
    showRecovery('O app demorou demais para abrir. Seus dados continuam salvos.');
  }, BOOT_MS);

  window.addEventListener('evolyn:app-ready', function () {
    window.clearTimeout(timer);
  });

  window.addEventListener('error', function (event) {
    if (booted() || !event || !event.error) return;
    showRecovery('Algo deu errado ao carregar o app.');
  });
})();
