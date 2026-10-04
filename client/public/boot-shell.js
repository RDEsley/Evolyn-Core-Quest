      (function () {
        var BOOT_MS = 12000;
        var shown = false;
        var shell = document.getElementById('evolyn-shell-boot');
        if (!shell) return;

        function saoPauloDayKey(date) {
          try {
            return new Intl.DateTimeFormat('en-CA', {
              timeZone: 'America/Sao_Paulo',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(date || new Date());
          } catch (error) {
            return '';
          }
        }

        function applyBootTheme() {
          var dayKey = saoPauloDayKey(new Date());
          var year = dayKey.slice(0, 4);
          var halloween = dayKey && dayKey >= year + '-10-24' && dayKey <= year + '-11-01';
          var src = halloween
            ? '/media/boot/evolyn-initialization-halloween.png'
            : '/media/boot/evolyn-initialization.png';
          document.documentElement.dataset.bootTheme = halloween ? 'halloween' : 'default';
          document.documentElement.style.backgroundColor = halloween ? '#1a1630' : '#0d3b2e';
          shell.style.backgroundImage = "url('" + src + "')";
          var preload = document.getElementById('evolyn-boot-preload');
          if (preload) preload.setAttribute('href', src);
        }

        applyBootTheme();

        function showRecovery(message) {
          if (shown || document.documentElement.classList.contains('evolyn-booted')) return;
          shown = true;
          shell.className = 'evolyn-shell-boot is-recovery';
          shell.style.display = '';
          shell.style.backgroundImage = 'none';
          shell.setAttribute('aria-hidden', 'false');
          shell.innerHTML =
            '<div class="evolyn-shell-boot__panel">' +
            '<img src="/brand/app-icon-192.png" alt="" width="56" height="56" style="border-radius:14px;margin-inline:auto" />' +
            '<strong style="color:#17332c;font-size:1.05rem">Não foi possível iniciar o Evolyn</strong>' +
            '<p style="margin:0;max-width:18rem;text-align:center;font-weight:600;color:#5b716c">' +
            (message || 'O app demorou demais para abrir. Seus dados continuam salvos.') +
            '</p>' +
            '<button type="button" id="evolyn-shell-reload">Recarregar app</button>' +
            '</div>';
          var btn = document.getElementById('evolyn-shell-reload');
          if (btn) btn.onclick = function () { window.location.reload(); };
        }

        var timer = window.setTimeout(function () {
          showRecovery('O Evolyn não terminou de abrir a tempo.');
        }, BOOT_MS);

        function clearBootWatch() {
          window.clearTimeout(timer);
          if (!shown && shell && !shell.classList.contains('is-recovery')) {
            shell.style.display = 'none';
          }
        }

        // React montou ≠ app pronto. Só cancela watchdog no boot real.
        window.addEventListener('evolyn:app-ready', clearBootWatch);
        document.addEventListener('DOMContentLoaded', function () {
          if (document.documentElement.classList.contains('evolyn-booted')) clearBootWatch();
        });

        window.addEventListener('error', function (event) {
          if (document.documentElement.classList.contains('evolyn-booted')) return;
          if (!event || !event.error) return;
          showRecovery('Falha ao carregar o Evolyn.');
        });
        window.addEventListener('unhandledrejection', function () {
          if (document.documentElement.classList.contains('evolyn-booted')) return;
        });
      })();
