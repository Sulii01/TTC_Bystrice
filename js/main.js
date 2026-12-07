// TTC Bystřice — jednoduchá interaktivita webu (mobilní menu)
document.addEventListener('DOMContentLoaded', function () {
  var toggle = document.querySelector('.nav__toggle');
  var list = document.querySelector('.nav__list');

  if (toggle && list) {
    toggle.addEventListener('click', function () {
      list.classList.toggle('open');
    });
  }

  // Rozbalení "Týmy" v mobilním menu klikem (na desktopu funguje hover z CSS)
  document.querySelectorAll('.nav__dropdown > a').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (window.innerWidth <= 860) {
        e.preventDefault();
        link.parentElement.classList.toggle('open');
      }
    });
  });

  // Fotogalerie — kliknutí na náhled otevře fotku ve zvětšeném okně (lightbox)
  var lightbox = document.getElementById('lightbox');
  if (lightbox) {
    var lightboxImg = lightbox.querySelector('img');
    // delegace: funguje i pro fotky, které se do stránky načtou až později (z databáze)
    document.addEventListener('click', function (e) {
      var item = e.target.closest && e.target.closest('.gallery-item');
      if (!item) return;
      var fullImg = item.querySelector('img');
      if (!fullImg) return;
      lightboxImg.src = fullImg.getAttribute('src');
      lightboxImg.alt = fullImg.getAttribute('alt') || '';
      lightbox.classList.add('open');
    });
    lightbox.addEventListener('click', function () {
      lightbox.classList.remove('open');
      lightboxImg.src = '';
    });
  }

  // Živě ze STIS (stránky týmů): přepínání mezi rozpisem a tabulkou ve vloženém okně
  document.querySelectorAll('.zive__tabs').forEach(function (tabs) {
    var sekce = tabs.closest('section');
    var okno = sekce.querySelector('iframe');
    var odkaz = sekce.querySelector('[data-zive-odkaz]');
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-zive]');
      if (!b) return;
      tabs.querySelectorAll('[data-zive]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      okno.src = b.getAttribute('data-zive');
      okno.title = 'Živě ze STIS: ' + b.textContent;
      if (odkaz) odkaz.href = b.getAttribute('data-zive');
    });
  });

  // Nejbližší zápasy (hlavní stránka): zápas, který už proběhl, nenechat vypadat jako budoucí.
  // Data ze STIS se nahrávají ručně, takže mezi nahráním může zápas proběhnout.
  document.querySelectorAll('#zapas .match-card').forEach(function (karta) {
    var meta = karta.querySelector('.match-card__meta');
    var m = meta && /(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(meta.textContent);
    if (!m) return;
    var kdy = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 23), +(m[5] || 59));
    if (Date.now() < kdy.getTime() + 3 * 3600 * 1000) return;   // ještě neproběhl (počítáme 3 h na zápas)
    var odkaz = karta.querySelector('.match-card__link');
    var tym = odkaz ? odkaz.getAttribute('href') : '';
    var info = document.createElement('p');
    info.className = 'match-card__probehl';
    info.innerHTML = 'Tento zápas už proběhl (' + m[1] + '. ' + m[2] + '.). Aktuální rozpis najdete' +
      (tym ? ' na <a href="' + tym + '#zive">stránce týmu</a>.' : ' na stránce týmu.');
    karta.querySelectorAll('.match-card__teams, .match-card__meta').forEach(function (el) { el.hidden = true; });
    karta.insertBefore(info, odkaz || null);
  });
});
