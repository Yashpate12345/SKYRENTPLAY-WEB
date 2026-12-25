/* SkyRent Play: prices, booking form and WhatsApp messages.
   To change a price or the phone number, edit the values below.
   Prices are also written in index.html (plan cards, FAQ and the search data at the top).
   Savings and hourly prices are worked out from these numbers. "pads" is how many controllers a plan includes. */
(function () {
  var WHATSAPP = '919702000935';
  var EXTRA_CONTROLLER = 50; // each
  // Same-day delivery within 3 hours runs between these hours, Mumbai time (24-hour clock).
  // The 6 pm cut-off is also written in index.html (plans section and FAQ).
  var FAST_FROM = 9, FAST_UNTIL = 18;
  var PLANS = {
    '6h': { name: '6 hours', price: 699, hours: 6, pads: 1 },
    '24h': { name: '24 hours', price: 1199, hours: 24, pads: 2 },
    '7d': { name: '7 days', price: 4899, hours: 168, pads: 2 },
    '30d': { name: '30 days', price: 14999, hours: 720, pads: 2 }
  };

  var $ = function (id) { return document.getElementById(id); };
  var rupees = function (n) { return '\u20B9' + n.toLocaleString('en-IN'); };
  var form = $('booking-form');
  var wantedPads = 0; // how many controllers the visitor picked, 0 until they choose

  function chosenPlan() { return form.elements.plan.value; }
  function pads() { return Math.max(wantedPads, PLANS[chosenPlan()].pads); }
  function extraPads() { return pads() - PLANS[chosenPlan()].pads; }
  function total() { return PLANS[chosenPlan()].price + extraPads() * EXTRA_CONTROLLER; }

  // What the same number of days would cost at the 24-hour price, and what a longer plan saves.
  function singleDays(id) { return PLANS[id].hours / 24 * PLANS['24h'].price; }
  function saving(id) { return Math.max(0, singleDays(id) - PLANS[id].price); }
  function hourly(id) { return PLANS[id].price / PLANS[id].hours; }
  function each(name, fn) { document.querySelectorAll('[data-' + name + ']').forEach(function (el) { fn(el, el.getAttribute('data-' + name)); }); }

  function prettyDate(value) {
    if (!value) return 'As soon as possible';
    var p = value.split('-');
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function delivery() {
    var now = new Date(Date.now() + 330 * 60000); // India is 5 h 30 min ahead of UTC
    var hour = now.getUTCHours(), date = form.elements.date.value;
    if (date && date > now.toISOString().slice(0, 10)) return 'Free, scheduled';
    if (chosenPlan() === '6h') return hour < FAST_UNTIL ? 'Free, fixed time' : 'Free, next available time';
    if (hour < FAST_FROM) return 'Free, this morning';
    return hour < FAST_UNTIL ? 'Free, within 3 hours' : 'Free, next morning';
  }

  function message() {
    var name = form.elements.name.value.trim();
    var area = form.elements.area.value.trim();
    var lines = ['Hi SkyRent Play! I\'d like to book a PS5.', ''];
    if (name) lines.push('Name: ' + name);
    lines.push('Plan: ' + PLANS[chosenPlan()].name + ' (' + rupees(PLANS[chosenPlan()].price) + ')');
    lines.push('Controllers: ' + pads() + (extraPads() ? ' (' + PLANS[chosenPlan()].pads + ' included + ' + extraPads() + ' extra, +' + rupees(extraPads() * EXTRA_CONTROLLER) + ')' : ' (included)'));
    lines.push('Delivery: ' + delivery());
    lines.push('Start date: ' + prettyDate(form.elements.date.value));
    if (area) lines.push('Delivery area: ' + area);
    lines.push('Deposit: ' + rupees(0), 'Total: ' + rupees(total()) + ' (GST included)');
    return lines.join('\n');
  }
  function link() { return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(message()); }

  function refresh() {
    var id = chosenPlan(), extra = extraPads();
    $('sum-plan').textContent = PLANS[id].name;
    $('sum-base').textContent = rupees(PLANS[id].price);
    $('save-row').hidden = id === '6h' || !saving(id);
    $('sum-save').textContent = rupees(saving(id));
    $('sum-pads').textContent = PLANS[id].pads;
    $('sum-extra').textContent = extra ? extra + ' \u00D7 ' + rupees(EXTRA_CONTROLLER) + ' = ' + rupees(extra * EXTRA_CONTROLLER) : 'Not added';
    $('pads-help').textContent = 'Your plan includes ' + PLANS[id].pads + '. Each extra controller is ' + rupees(EXTRA_CONTROLLER) + '.';
    [].forEach.call(form.elements.pads, function (box) {
      var more = box.value - PLANS[id].pads;
      box.parentNode.hidden = more < 0;
      box.checked = +box.value === pads();
      box.parentNode.querySelector('span').textContent = more > 0 ? '+' + rupees(more * EXTRA_CONTROLLER) : 'Free';
    });
    $('sum-delivery').textContent = delivery();
    $('sum-date').textContent = prettyDate(form.elements.date.value);
    $('sum-total').textContent = rupees(total());
    $('direct-link').href = link();
    each('price', function (el, p) { el.textContent = rupees(PLANS[p].price); });
    each('hour', function (el, p) { el.textContent = rupees(Math.round(hourly(p))); });
    each('bar', function (el, p) { el.style.width = hourly(p) / hourly('6h') * 100 + '%'; });
    each('was', function (el, p) { el.textContent = rupees(singleDays(p)); });
    each('save', function (el, p) { el.textContent = rupees(saving(p)); });
    each('off', function (el, p) { el.textContent = Math.floor(saving(p) / singleDays(p) * 100) + '%'; });
    document.querySelectorAll('.plan').forEach(function (el) { el.classList.toggle('is-chosen', el.dataset.plan === id); });
  }

  function onEdit(e) {
    if (e.target.name === 'pads') wantedPads = +e.target.value;
    refresh();
  }
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  document.querySelectorAll('[data-choose]').forEach(function (a) {
    a.addEventListener('click', function () { form.elements.plan.value = a.dataset.choose; refresh(); });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    refresh();
    $('sent-note').hidden = false;
    window.open(link(), '_blank', 'noopener');
  });

  $('copy-message').addEventListener('click', function () {
    var btn = this;
    var done = function (ok) {
      btn.textContent = ok ? 'Message copied' : 'Could not copy';
      setTimeout(function () { btn.textContent = 'Copy message'; }, 2000);
    };
    var oldWay = function () {
      var t = document.createElement('textarea');
      t.value = message();
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t);
      t.select();
      var ok = document.execCommand('copy');
      t.remove();
      done(ok);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(message()).then(function () { done(true); }, oldWay);
    else oldWay();
  });

  // No bookings in the past (uses the visitor's own date, not UTC).
  var d = new Date();
  form.elements.date.min = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  // Phone menu
  var menuBtn = $('menu-toggle'), nav = $('site-nav');
  function setMenu(open) { menuBtn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('is-open', open); }
  menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  // The phone booking bar hides while the first screen or the form is showing.
  var bar = $('book-bar'), seen = new Set();
  var io = new IntersectionObserver(function (list) {
    list.forEach(function (i) { i.isIntersecting ? seen.add(i.target) : seen.delete(i.target); });
    bar.classList.toggle('is-shown', seen.size === 0);
  });
  io.observe(document.querySelector('.hero'));
  io.observe($('book'));

  $('year').textContent = new Date().getFullYear();
  refresh();
  setInterval(refresh, 60000); // keeps the delivery time right if the page stays open

  // Load the 3D view after the page itself is ready, so text and buttons appear first.
  window.addEventListener('load', function () {
    var s = document.createElement('script');
    s.src = 'js/viewer.js';
    document.body.appendChild(s);
  });
})();
