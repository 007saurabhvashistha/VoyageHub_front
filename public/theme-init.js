// Applies the saved or system colour theme before the first paint so the page never flashes.
// Loaded as a file because the Content-Security-Policy does not allow inline scripts.
(function () {
  var KEY = 'voyagehub-theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function saved() {
    try { var value = window.localStorage.getItem(KEY); return value === 'light' || value === 'dark' ? value : null; } catch { return null; }
  }
  function apply() {
    root.setAttribute('data-theme', saved() || (media && media.matches ? 'dark' : 'light'));
  }
  apply();
  if (media && media.addEventListener) media.addEventListener('change', function () { if (!saved()) apply(); });
}());
