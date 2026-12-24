/* Google Ads conversion tag. Not loaded on patient-portal or staff pages (no PHI to Google). */
(function () {
  var ID = 'AW-18629842392';
  var CALL = ID + '/AKkYCN-JhtQdENirs7NF';
  var FORMS = ID + '/OrJlCOKJhtQdENirs7NF';
  var s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', ID, { allow_ad_personalization_signals: false });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h.indexOf('tel:') === 0) {
      gtag('event', 'conversion', { send_to: CALL, value: 40.0, currency: 'USD' });
    } else if (/patient-portal\/(index\.html)?$|new-patient-forms/.test(h)) {
      gtag('event', 'conversion', { send_to: FORMS, value: 10.0, currency: 'USD' });
    }
  }, true);
})();
