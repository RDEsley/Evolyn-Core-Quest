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
    // Mostra o pet escolhido pela pessoa (salvo no aparelho), ou o Broto clássico.
    var pet = 'classico';
    try {
      var saved = window.localStorage.getItem('evolyn:pet');
      if (saved && /^[a-z]+$/.test(saved)) pet = saved;
    } catch (e) {
      /* sem armazenamento */
    }
    shell.innerHTML =
      '<div class="evolyn-shell-boot__panel">' +
      '<img src="/media/pets/' + pet + '.svg" alt="" width="64" height="70" />' +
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
