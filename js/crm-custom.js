/* Chromata CRM — Tools: the custom quote builder. Loaded after crm.js and BEFORE crm-views.js (which starts the app).

   For events that are not weddings (a Christmas party, a Bar Mitzvah, a brand film...) the studio composes a quote of its own in the same look as the
   website quotation: its own packages (names, prices, descriptions), a comparison table that reads them, video upgrades, travel, and the pictures it wants.
   Saving creates (or updates) a project with a private link, proposal.html#<slug>-<ref>. The page behind that link reads everything from the database
   (quote_status), so a change saved here shows on the same link by itself. Nothing in the link carries a price. */
(function () {
  "use strict";
  var A = window.CRMApp, S = A.S, api = A.api, C = A.C, esc = A.esc, eur = A.eur, $ = A.$, $$ = A.$$, toast = A.toast, fail = A.fail, byId = A.byId, iso = A.iso, shell = A.shell;
  var Q = window.CQ;
  var MAX_PHOTOS = 24, MAX_PKG = 4, MAX_ROWS = 16, MAX_LINES = 24;
  var KINDS = ["Wedding", "Christmas party", "Bar Mitzvah", "Bat Mitzvah", "Birthday", "Anniversary", "Baptism", "Corporate event", "Brand film"];
  var DEFAULT_NOTE = "Travel fees and accommodation are not included in this total: to be confirmed, depending on the number of days and the dates.";

  var W = null;            // the quote being built (what the form says)
  var libTarget = "";      // where a picture picked in the library goes: "hero" | "gallery" | "" (closed)
  var busy = false;

  var dayOf = function (ts) { return ts ? String(ts).slice(0, 10) : ""; };
  var issuedOf = function (p) { return dayOf(p.quote_issued_at || p.quote_sent_at || p.created_at) || iso(new Date()); };
  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var customList = function () { return S.projects.filter(function (p) { return p.quote_custom; }).sort(function (a, b) { return (b.created_at || "") < (a.created_at || "") ? -1 : 1; }); };

  /* ---------------- Tools home ---------------- */
  A.views.tools = function (sub, id) { if (sub === "quote") builder(id); else home(); };

  function home() {
    var list = customList();
    var rows = list.map(function (p) {
      var d = p.quote_custom || {}, link = p.proposal_url || "";
      return '<div class="crow"><div class="ct"><strong>' + esc(p.couple_names) + "</strong><small>" + esc([d.kind, p.wedding_date ? C.fmtDate(p.wedding_date) : "No date", p.collection, p.total ? eur(p.total) : ""].filter(Boolean).join(" · ")) + "</small></div>" +
        '<div class="ca">' + A.pill(p.status) + (p.client_selection ? '<span class="pill quote">Selection to review</span>' : "") + '<a class="btn sm" href="#/tools/quote/' + p.id + '">Edit</a><a class="btn ghost sm" href="#/tools/quote/copy-' + p.id + '">Duplicate</a>' +
        (link ? '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(link) + '">Open the page</a>' : "") + '<a class="btn ghost sm" href="#/project/' + p.id + '">Project</a></div></div>';
    }).join("");
    shell("tools", '<header class="top"><h1>Tools</h1></header>' +
      '<section class="cr-card"><div class="sh"><h2>Custom quote</h2><a class="btn" href="#/tools/quote/new">New custom quote</a></div>' +
      '<p class="hint">Make a quote of your own, in the same look as the website quotation, for events that are not weddings (Christmas party, Bar Mitzvah, a brand film…). ' +
      "You choose the names of the packages, their prices and descriptions, what each one includes (the comparison follows), video upgrades, and the pictures. " +
      "It becomes a project with a private link, exactly like a quote from the website.</p>" +
      (rows || '<p class="empty">No custom quote yet.</p>') + "</section>");
  }

  /* ---------------- the working copy ---------------- */
  function fromDef(d, p) {
    return { id: p.id || "", ref: p.quote_ref || "", url: p.proposal_url || "", names: p.couple_names || "", email: p.couple_email || "", date: p.wedding_date || "", venue: p.venue || "", place: p.location || "",
      kind: d.kind, word: d.word, lead: d.lead, hero: d.hero, photosTitle: d.photosTitle, chosen: d.chosen, packages: copy(d.packages), features: copy(d.features), lines: d.lines.map(function (l) { var c = copy(l); c.incText = l.inc.join("\n"); return c; }), extra: copy(d.extra), photos: copy(d.photos),
      photo: copy(d.photo), filmTitle: d.filmTitle || "",
      wp: !!d.wp, travelShow: d.travel.show, travelTbc: d.travel.tbc, travelPriced: !!d.travel.priced, note: d.note, aboutOn: d.about.on, aboutText: d.about.text, films: d.films, videos: copy(d.videos), videosTitle: d.videosTitle,
      issued: p.id ? issuedOf(p) : iso(new Date()), status: p.status || "" };
  }
  function fresh() { var w = fromDef(Q.customClean(Q.customBlank()), {}); w.note = DEFAULT_NOTE; return w; }
  /* the form -> a clean definition (what is stored with the project) */
  function toDef() {
    var d = Q.customClean({ kind: W.kind, word: W.word, lead: W.lead, hero: W.hero, photosTitle: W.photosTitle, chosen: W.chosen, packages: W.packages, features: W.features, lines: W.lines.map(function (l) { return Object.assign({}, l, { inc: String(l.incText || "").split("\n") }); }), extra: W.extra, photos: W.photos,
      photo: W.photo, filmTitle: W.filmTitle,
      wp: W.wp, travel: { show: W.travelShow, tbc: W.travelTbc && !W.travelPriced, priced: !!W.travelPriced }, note: W.note, about: { on: W.aboutOn, text: W.aboutText === Q.ABOUT_GENERIC ? "" : W.aboutText }, films: W.films, videos: W.videos, videosTitle: W.videosTitle });
    delete d.names; delete d.date; delete d.place; delete d.venue; delete d.planner;   // who it is for lives in the project columns
    return d;
  }
  function pkgById(id) { for (var i = 0; i < W.packages.length; i++) if (W.packages[i].id === id) return W.packages[i]; return null; }
  function newPkgId() { var n = "abcdefghijklmnopqrstuvwxyz"; for (var i = 0; i < n.length; i++) if (!pkgById(n[i])) return n[i]; return "p" + Date.now(); }

  /* "features.2.on.1" -> W.features[2].on[1] */
  function setPath(path, v) {
    var k = path.split("."), o = W;
    for (var i = 0; i < k.length - 1; i++) o = o[k[i]];
    o[k[k.length - 1]] = v;
  }

  /* ---------------- builder ---------------- */
  function builder(id) {
    var p = null;
    if (!id || id === "new") W = fresh();
    else if (id.indexOf("copy-") === 0 && (p = byId(S.projects, id.slice(5))) && p.quote_custom) {
      W = fromDef(Q.customClean(p.quote_custom), Object.assign({}, p, { id: "", quote_ref: "", proposal_url: "" }));
      W.names = p.couple_names + " (copy)"; W.id = ""; W.ref = ""; W.url = ""; W.date = ""; W.issued = iso(new Date());
    } else if (id.indexOf("from-") === 0 && (p = byId(S.projects, id.slice(5))) && !p.quote_custom && A.quoteEditor && A.quoteEditor.toCustom) {
      /* a website quote (quotation / quotation-WP) opened in this builder: nothing is stored until "Save" */
      W = fromDef(Q.customClean(A.quoteEditor.toCustom(p)), p); W._conv = true;
    } else if ((p = byId(S.projects, id)) && p.quote_custom) W = fromDef(Q.customClean(p.quote_custom), p);
    else { location.hash = "#/tools"; return; }
    libTarget = "";
    draw();
  }

  var tr = function (b, key, extra) { return ' data-b="' + b + '"' + (extra || ""); };
  function thumb(src) { return '<img class="qb-img" alt="" src="' + esc(src) + '">'; }

  /* the wedding planner rate of a package or a line (private: only used when the planner rates are on) */
  function rateSel(path, val) {
    var list = [0, 5, 10]; if (list.indexOf(+val) < 0) list.push(+val);
    return '<label class="fld"><span>Planner rate <small>(private)</small></span><select' + tr(path) + ">" + list.map(function (r) { return '<option value="' + r + '"' + (r === +val ? " selected" : "") + ">+" + r + "%</option>"; }).join("") + "</select></label>";
  }
  function packagesHTML() {
    var n = W.packages.length;
    return W.packages.map(function (p, i) {
      return '<div class="qb-pkg' + (W.chosen === p.id ? " on" : "") + '"><label class="qe-chk"><input type="radio" name="qbChosen" data-chosen="' + i + '"' + (W.chosen === p.id ? " checked" : "") + "> <strong>For this client</strong> <small>(the one in the quote, shown in yellow)</small></label>" +
        '<div class="grid2"><label class="fld"><span>Name</span><input type="text"' + tr("packages." + i + ".name") + ' maxlength="60" value="' + esc(p.name) + '"></label>' +
        '<label class="fld"><span>Price (€)</span><input type="number" min="0" step="any"' + tr("packages." + i + ".price") + ' value="' + (p.price || "") + '" placeholder="0"></label>' + (W.wp ? rateSel("packages." + i + ".rate", p.rate) : "") + '</div>' +
        '<label class="fld"><span>Description <small>(as long as you like, up to 2000 characters: under the name, in the comparison and on the quote line)</small></span><textarea rows="5" maxlength="2000"' + tr("packages." + i + ".sub") + ">" + esc(p.sub) + "</textarea></label>" +
        pkgTravelHTML(p, i) +
        '<div class="qb-act">' + (i > 0 ? '<button class="btn ghost sm" type="button" data-act="pkg-left" data-i="' + i + '" aria-label="Move left">&larr; Left</button>' : "") +
        (i < n - 1 ? '<button class="btn ghost sm" type="button" data-act="pkg-right" data-i="' + i + '" aria-label="Move right">Right &rarr;</button>' : "") +
        (n > 1 ? '<button class="btn danger sm" type="button" data-act="pkg-del" data-i="' + i + '">Remove</button>' : "") + "</div></div>";
    }).join("");
  }
  /* the travel / accommodation costs of one package (they depend on the crew: more shooters, more flights and rooms). What they are depends on the choice made in "Travel and accommodation". */
  var pkgTravelSum = function (p) { var t = p.travel || {}; return (+t.flight || 0) + (+t.stay || 0) + (+t.local || 0); };
  function pkgTravelHTML(p, i) {
    if (!W.travelShow) return "";
    var t = p.travel || {}, b = "packages." + i + ".travel.", box = '<div class="fld" style="margin:8px 0 0"><span>Travel and accommodation for this ' + esc(W.word || "package") + "</span>";
    var money = function (k, label) { return '<label class="fld"><span>' + label + ' (€)</span><input type="number" min="0" step="any"' + tr(b + k) + ' value="' + (t[k] || "") + '" placeholder="0"></label>'; };
    if (W.travelPriced) return box + '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">' + money("flight", "Flights") + money("stay", "Accommodation") + money("local", "Local expenses") + "</div>" +
      '<p class="hint" style="margin:4px 0 0">Travel total for this ' + esc(W.word || "package") + ': <strong id="qbTrvSum' + i + '">' + eur(pkgTravelSum(p)) + "</strong> · a part left at 0 is not shown to the client</p></div>";
    if (W.travelTbc) return box + '<p class="hint" style="margin:0">To be confirmed: nothing to set. Choose “Included” or “Priced” under Travel and accommodation to give this ' + esc(W.word || "package") + " its own amounts.</p></div>";
    return box + '<div style="max-width:260px">' + money("amount", "Amount added to the total") + '</div><p class="hint" style="margin:4px 0 0">Empty or 0 = included at no extra cost. The client reads “Included”, without the amount.</p></div>';
  }
  /* ---------------- photography collections: one editor, for a quote (builder) and for the website quotation (Settings) ----------------
     P = { on, title, chosen, packages: [{ id, name, sub, price, rate, travel }], features: [{ k, on: [], d: [] }] }. Its fields carry data-ph (a path inside P)
     and its buttons data-phact, so they never mix with the rest of the builder. o: { chosen: show "For this client", travel: show each collection's travel costs,
     wp: show the planner rate, mode: the travel choice of the quote ("tbc" | "inc" | "p"), toggle: text of the "show" box }. */
  var phTravelSum = function (k) { var t = k.travel || {}; return (+t.flight || 0) + (+t.stay || 0) + (+t.local || 0); };
  var phNewId = function (P) { var n = 1; while (P.packages.some(function (k) { return k.id === "ph" + n; })) n++; return "ph" + n; };
  function phEditorHTML(P, o) {
    o = o || {};
    var n = P.packages.length, max = Q.PH_MAX, picked = Q.photoKey(P, P.chosen).split(",");
    var money = function (path, label, v) { return '<label class="fld"><span>' + label + ' (€)</span><input type="number" min="0" step="any" data-ph="' + path + '" value="' + (v || "") + '" placeholder="0"></label>'; };
    var travel = function (k, i) {
      if (!o.travel || o.mode === "tbc") return "";
      var t = k.travel || {}, b = "packages." + i + ".travel.";
      return '<div class="fld" style="margin:8px 0 0"><span>Travel and accommodation for this collection <small>(its own crew: added to the travel of the film)</small></span>' +
        (o.mode === "p" ? '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">' + money(b + "flight", "Flights", t.flight) + money(b + "stay", "Accommodation", t.stay) + money(b + "local", "Local expenses", t.local) + "</div>" +
          '<p class="hint" style="margin:4px 0 0">Travel total for this collection: <strong id="qbPhTrvSum' + i + '">' + eur(phTravelSum(k)) + "</strong></p>"
          : '<div style="max-width:260px">' + money(b + "amount", "Amount added to the total", t.amount) + "</div>") + "</div>";
    };
    var rate = function (k, i) {
      if (!o.wp) return "";
      var list = [0, 5, 10]; if (list.indexOf(+k.rate) < 0) list.push(+k.rate);
      return '<label class="fld"><span>Planner rate <small>(private)</small></span><select data-ph="packages.' + i + '.rate">' + list.map(function (r) { return '<option value="' + r + '"' + (r === +k.rate ? " selected" : "") + ">+" + r + "%</option>"; }).join("") + "</select></label>";
    };
    var cards = P.packages.map(function (k, i) {
      var inQ = picked.indexOf(k.id) > -1;
      return '<div class="qb-pkg' + (o.chosen && inQ ? " on" : "") + '">' +
        (o.chosen ? '<label class="qe-chk"><input type="checkbox" data-phchosen="' + k.id + '"' + (inQ ? " checked" : "") + "> <strong>In this client’s quote</strong> <small>(tick one, several or none; the client can still change it on their page)</small></label>" : "") +
        '<div class="grid2"><label class="fld"><span>Name</span><input type="text" data-ph="packages.' + i + '.name" maxlength="60" value="' + esc(k.name) + '"></label>' +
        money("packages." + i + ".price", "Price", k.price) + rate(k, i) + "</div>" +
        '<label class="fld"><span>Description <small>(under the name, in the comparison and on the quote line)</small></span><textarea rows="4" maxlength="2000" data-ph="packages.' + i + '.sub">' + esc(k.sub) + "</textarea></label>" +
        travel(k, i) +
        '<div class="qb-act">' + (i > 0 ? '<button class="btn ghost sm" type="button" data-phact="left" data-i="' + i + '">&larr; Left</button>' : "") +
        (i < n - 1 ? '<button class="btn ghost sm" type="button" data-phact="right" data-i="' + i + '">Right &rarr;</button>' : "") +
        (n > 1 ? '<button class="btn danger sm" type="button" data-phact="del" data-i="' + i + '">Remove</button>' : "") + "</div></div>";
    }).join("");
    var head = '<tr><th scope="col">What is included</th>' + P.packages.map(function (k, i) { return '<th scope="col" data-phth="' + i + '">' + esc(k.name) + "</th>"; }).join("") + "<th></th></tr>";
    var body = P.features.map(function (f, j) {
      return '<tr><td><input type="text" data-ph="features.' + j + '.k" maxlength="200" value="' + esc(f.k) + '" placeholder="e.g. Album" aria-label="Row label"></td>' +
        P.packages.map(function (k, i) {
          return '<td><div class="qb-cell"><input type="checkbox" data-ph="features.' + j + ".on." + i + '"' + (f.on[i] ? " checked" : "") + ' aria-label="Included in ' + esc(k.name) + '"><input type="text" data-ph="features.' + j + ".d." + i + '" maxlength="120" value="' + esc(f.d[i] || "") + '" placeholder="detail" aria-label="Detail for ' + esc(k.name) + '"></div></td>';
        }).join("") +
        '<td class="qb-rowact"><button class="btn ghost sm" type="button" data-phact="row-up" data-j="' + j + '" aria-label="Move up"' + (j === 0 ? " disabled" : "") + '>&uarr;</button><button class="btn ghost sm" type="button" data-phact="row-down" data-j="' + j + '" aria-label="Move down"' + (j === P.features.length - 1 ? " disabled" : "") + '>&darr;</button><button class="btn danger sm" type="button" data-phact="row-del" data-j="' + j + '" aria-label="Remove the row">&times;</button></td></tr>';
    }).join("");
    return '<label class="qe-chk"><input type="checkbox" data-ph="on"' + (P.on ? " checked" : "") + "> <strong>" + (o.toggle || "Show the photography collections") + "</strong></label>" +
      (P.on ? '<label class="fld" style="max-width:420px;margin:12px 0 14px"><span>Title of the section <small>(the big title above the photography cards)</small></span><input type="text" data-ph="title" maxlength="60" value="' + esc(P.title) + '"></label>' +
        '<div class="qb-pkgs">' + cards + "</div>" +
        (o.chosen ? '<p class="hint" style="margin-top:10px">' + (P.chosen ? "In the quote: <strong>" + esc(Q.photoList(P, P.chosen).map(function (k) { return k.name; }).join(" + ")) + "</strong>." : "No photography in the quote for now (nothing ticked).") + " The client sees every collection and can add or remove them.</p>" : "") +
        '<div class="acts"><button class="btn ghost" type="button" data-phact="add"' + (n >= max ? " disabled" : "") + ">Add a photography collection</button></div>" +
        '<h3 class="qb-h3">What each photography collection includes <small>(hours of presence, number of days, album…: tick it where it is included, the small text adds the detail)</small></h3>' +
        '<div class="qb-tblwrap"><table class="qb-tbl"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
        '<div class="acts"><button class="btn ghost" type="button" data-phact="row-add"' + (P.features.length >= MAX_ROWS ? " disabled" : "") + ">Add a row</button></div>" : "");
  }
  /* a field of the editor changed: returns "draw" (the editor must be redrawn), "chosen", "edit" (only the summary follows) or "" (not a field of the editor) */
  function phField(P, t) {
    if (t.hasAttribute("data-phchosen")) {   // a collection ticked or unticked for this client (several can be)
      var id = t.getAttribute("data-phchosen"), ids = Q.photoKey(P, P.chosen).split(",").filter(function (x) { return x && x !== id; });
      if (t.checked) ids.push(id);
      P.chosen = Q.photoKey(P, ids); return "chosen";
    }
    var path = t.getAttribute("data-ph"); if (!path) return "";
    var v = t.type === "checkbox" ? t.checked : t.value;
    if (/^features\.\d+\.on\.\d+$/.test(path)) v = t.checked ? 1 : 0;
    if (/\.(price|rate)$/.test(path) || /\.travel\.(amount|flight|stay|local)$/.test(path)) v = t.value === "" ? 0 : +t.value;
    var k = path.split("."), obj = P;
    for (var i = 0; i < k.length - 1; i++) { if (obj[k[i]] == null) obj[k[i]] = {}; obj = obj[k[i]]; }
    obj[k[k.length - 1]] = v;
    if (path === "on") return "draw";
    var mt = /^packages\.(\d+)\.travel\./.exec(path);
    if (mt) { var s = $("#qbPhTrvSum" + mt[1]); if (s) s.textContent = eur(phTravelSum(P.packages[+mt[1]])); }
    var mn = /^packages\.(\d+)\.name$/.exec(path);
    if (mn) { var th = $('[data-phth="' + mn[1] + '"]'); if (th) th.textContent = v; }
    return "edit";
  }
  /* a button of the editor: true when something changed (the editor is then redrawn) */
  function phAction(P, b) {
    var act = b.getAttribute("data-phact"), i = +b.getAttribute("data-i"), j = +b.getAttribute("data-j"), K = P.packages, F = P.features;
    switch (act) {
      case "add":
        if (K.length >= Q.PH_MAX) return false;
        K.push({ id: phNewId(P), name: "Photography " + ["I", "II", "III", "IV"][K.length], sub: "", price: 0, rate: 10, travel: { amount: 0, flight: 0, stay: 0, local: 0 } });
        F.forEach(function (f) { f.on.push(1); f.d.push(""); }); return true;
      case "del":
        if (K.length < 2 || !confirm("Remove the photography collection “" + K[i].name + "”? Its column disappears from the comparison.")) return false;
        P.chosen = Q.photoKey(P, P.chosen.split(",").filter(function (x) { return x !== K[i].id; }));
        K.splice(i, 1); F.forEach(function (f) { f.on.splice(i, 1); f.d.splice(i, 1); }); return true;
      case "left": case "right": var dd = act === "left" ? -1 : 1; move(K, i, dd); F.forEach(function (f) { move(f.on, i, dd); move(f.d, i, dd); }); return true;
      case "row-add": if (F.length >= MAX_ROWS) return false; F.push({ k: "", on: K.map(function () { return 1; }), d: K.map(function () { return ""; }) }); return true;
      case "row-del": F.splice(j, 1); return true;
      case "row-up": move(F, j, -1); return true;
      case "row-down": move(F, j, 1); return true;
    }
    return false;
  }
  A.photoEditor = { html: phEditorHTML, field: phField, action: phAction };

  /* the travel of each film package, then of each photography collection (shown), as the Travel section lists them */
  function travelTabRows() {
    var amt = function (p) { return W.travelPriced ? pkgTravelSum(p) : +(p.travel && p.travel.amount) || 0; };
    var row = function (label, v, id) { return '<tr><td style="padding:2px 14px 2px 0">' + esc(label) + '</td><td style="padding:2px 0;text-align:right"><strong' + (id ? ' id="' + id + '"' : "") + ">" + eur(v) + "</strong></td></tr>"; };
    return W.packages.map(function (p, i) { return row(p.name, amt(p), "qbTrvTab" + i); }).join("") +
      (W.photo && W.photo.on ? W.photo.packages.map(function (k) { return row("Photography · " + k.name, amt(k)); }).join("") : "");
  }
  function paintTravelTab() { var t = $("#qbTrvTab"); if (t) t.innerHTML = travelTabRows(); }
  function featuresHTML() {
    var head = '<tr><th scope="col">What is included</th>' + W.packages.map(function (p, i) { return '<th scope="col" data-th="' + i + '">' + esc(p.name) + "</th>"; }).join("") + "<th></th></tr>";
    var body = W.features.map(function (f, j) {
      return "<tr><td><input type=\"text\"" + tr("features." + j + ".k") + ' maxlength="200" value="' + esc(f.k) + '" placeholder="e.g. Drone footage" aria-label="Row label"></td>' +
        W.packages.map(function (p, i) {
          return '<td><div class="qb-cell"><input type="checkbox"' + tr("features." + j + ".on." + i) + (f.on[i] ? " checked" : "") + ' aria-label="Included in ' + esc(p.name) + '"><input type="text"' + tr("features." + j + ".d." + i) + ' maxlength="120" value="' + esc(f.d[i] || "") + '" placeholder="detail" aria-label="Detail for ' + esc(p.name) + '"></div></td>';
        }).join("") +
        '<td class="qb-rowact"><button class="btn ghost sm" type="button" data-act="row-up" data-j="' + j + '" aria-label="Move up"' + (j === 0 ? " disabled" : "") + '>&uarr;</button><button class="btn ghost sm" type="button" data-act="row-down" data-j="' + j + '" aria-label="Move down"' + (j === W.features.length - 1 ? " disabled" : "") + '>&darr;</button><button class="btn danger sm" type="button" data-act="row-del" data-j="' + j + '" aria-label="Remove the row">&times;</button></td></tr>';
    }).join("");
    return '<div class="qb-tblwrap"><table class="qb-tbl"><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  function linesHTML() {
    return W.lines.map(function (l, j) {
      return '<div class="qb-line' + (l.on ? " on" : "") + '"><label class="qe-chk qb-ok"><input type="checkbox"' + tr("lines." + j + ".on") + (l.on ? " checked" : "") + '> <strong>Validated by the client</strong> <small>(ticked: counts in the total · unticked: only listed as a video upgrade, the total does not move)</small></label><div class="qb-line__a"><label class="fld"><span>Line</span><input type="text"' + tr("lines." + j + ".name") + ' maxlength="200" value="' + esc(l.name) + '" placeholder="e.g. Extra hour of filming"></label>' +
        '<label class="fld"><span>Price' + (l.days ? " per day" : "") + ' (€)</span><input type="number" step="any"' + tr("lines." + j + ".price") + ' value="' + (l.price === 0 ? "" : l.price) + '" placeholder="0"></label>' +
        (l.days ? '<label class="fld"><span>' + (l.days.extra ? "Extra days" : "Days") + ' <small>(the client changes it, from 1)</small></span><select' + tr("lines." + j + ".qty") + ">" + [1, 2, 3, 4, 5].filter(function (n) { return n <= l.days.max; }).map(function (n) { return '<option value="' + n + '"' + (n === l.qty ? " selected" : "") + ">" + n + (n > 1 ? " days" : " day") + "</option>"; }).join("") + "</select></label>" +
          '<div class="fld"><span>Unit</span><input type="text" value="day" disabled aria-label="Unit"></div></div>'
        : '<label class="fld"><span>Qty</span><input type="number" min="1" max="99" step="1"' + tr("lines." + j + ".qty") + ' value="' + (l.qty || 1) + '"></label>' +
          '<label class="fld"><span>Unit <small>(optional)</small></span><input type="text"' + tr("lines." + j + ".unit") + ' maxlength="20" value="' + esc(l.unit) + '" placeholder="hour"></label></div>') +
        '<label class="qe-chk" style="margin:4px 0 4px"><input type="checkbox"' + tr("lines." + j + ".days") + (l.days ? " checked" : "") + '> <strong>Sold per day</strong> <small>(the price above is for one day: a row 1 to ' + Q.DAYS_MAX + ' lets the client choose the number of days, with a discount when they book several)</small></label>' +
        (l.days ? '<div class="grid2"><label class="fld"><span>Discount (%)</span><input type="number" min="0" max="90" step="any"' + tr("lines." + j + ".days.off") + ' value="' + l.days.off + '"></label>' +
          '<label class="fld"><span>Discount from</span><select' + tr("lines." + j + ".days.from") + ">" + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === l.days.from ? " selected" : "") + ">" + n + (n > 1 ? " days" : " day") + "</option>"; }).join("") + "</select></label>" +
          '<label class="fld"><span>At most</span><select' + tr("lines." + j + ".days.max") + ">" + [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === l.days.max ? " selected" : "") + ">" + n + (n > 1 ? " days" : " day") + "</option>"; }).join("") + "</select></label></div>" +
          "" : "") +
        '<label class="fld"><span>Comes with another upgrade <small>(for an extra day: the client can only pick it together with that upgrade)</small></span><select' + tr("lines." + j + ".req") + '>' + [["", "No, it can be picked alone"], ["next", "Yes: the upgrade just below it"], ["prev", "Yes: the upgrade just above it"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (l.req || "") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
        (W.wp ? rateSel("lines." + j + ".rate", l.rate) : "") + '<label class="fld"><span>Listed in <small>(the section of the quote where the client finds it)</small></span><select' + tr("lines." + j + ".group") + '>' + [["", "Video upgrades (red section)"], ["team", "Extra hands"], ["options", "Your options"], ["further", "Go further"], ["privacy", "About privacy"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (l.group || "") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>" +
        '<label class="fld"><span>Description <small>(optional · a blank line starts a new paragraph)</small></span><textarea rows="' + (l.card || l.band ? 7 : 3) + '" maxlength="1500"' + tr("lines." + j + ".sub") + '>' + esc(l.sub) + '</textarea></label>' +
        '<label class="qe-chk" style="margin:4px 0 4px"><input type="checkbox"' + tr("lines." + j + ".band") + (l.band ? " checked" : "") + '> <strong>Show as a separate line under the comparison</strong> <small>(like the extra: the description and what is included are readable at once, with a box to add it to the quote)</small></label>' +
        (l.band ? "" : '<label class="qe-chk" style="margin:4px 0 8px"><input type="checkbox"' + tr("lines." + j + ".card") + (l.card ? " checked" : "") + '> <strong>Show as a clickable card</strong> <small>(in the “Video upgrades” section of the quote: the client opens it to read the description and what is included)</small></label>') +
        (l.card || l.band ? '<label class="fld"><span>What is included <small>(one item per line, 12 at most)</small></span><textarea rows="5" maxlength="1500"' + tr("lines." + j + ".incText") + '>' + esc(l.incText || "") + '</textarea></label>' : "") +
        '<div class="qb-act"><button class="btn ghost sm" type="button" data-act="line-up" data-j="' + j + '"' + (j === 0 ? " disabled" : "") + '>&uarr; Up</button><button class="btn ghost sm" type="button" data-act="line-down" data-j="' + j + '"' + (j === W.lines.length - 1 ? " disabled" : "") + '>&darr; Down</button><button class="btn danger sm" type="button" data-act="line-del" data-j="' + j + '">Remove</button></div></div>';
    }).join("");
  }
  /* the "Extra as per ..." line: a price for every package, added to the quote by itself for the package chosen */
  function extraHTML() {
    var x = W.extra;
    return '<section class="cr-card"><h2>Extra under the comparison</h2><p class="hint">A clearly visible line under the comparison for something that costs more depending on the package (for example “Extra as per Christmas day coverage”). The amount of the package chosen for this client is added to the quote by itself.</p>' +
      '<label class="qe-chk"><input type="checkbox"' + tr("extra.on") + (x.on ? " checked" : "") + "> Show this extra</label>" +
      (x.on ? '<label class="fld" style="margin-top:10px"><span>Text of the line</span><input type="text"' + tr("extra.label") + ' maxlength="160" value="' + esc(x.label) + '" placeholder="Extra as per Christmas day coverage"></label>' +
        '<label class="fld"><span>Small text <small>(optional)</small></span><input type="text"' + tr("extra.sub") + ' maxlength="300" value="' + esc(x.sub) + '" placeholder="Added to the quote for the package you choose"></label>' +
        '<div class="grid2">' + W.packages.map(function (p, i) { return '<label class="fld"><span>Extra for ' + esc(p.name) + ' (€)</span><input type="number" min="0" step="any"' + tr("extra.prices." + i) + ' value="' + (x.prices[i] || "") + '" placeholder="0"></label>'; }).join("") + "</div>" : "") + "</section>";
  }
  /* the film director upgrade, ready to use (price and wording can be edited afterwards) */
  function directorLine() {
    var l = Q.directorLine(); l.incText = l.inc.join("\n"); return l;
  }
  /* the Super 16mm film camera with its camera operator (one day, 5 000 €, ticked) and its "Extra day" option (one more day, 5 000 € − 20% = 4 000 €), above it */
  function super16Line() {
    var l = Q.super16Line(); l.incText = l.inc.join("\n"); return l;
  }
  function super16ExtraLine() {
    var l = Q.super16ExtraLine(); l.incText = l.inc.join("\n"); return l;
  }
  /* the videos of the quote: a box per YouTube / Vimeo link, they replace the wedding films */
  function videoStatus(u) { var p = String(u || "").trim() ? Q.parseVideo(u) : null; return !String(u || "").trim() ? "" : p ? (p.yt ? "✓ YouTube video" : "✓ Vimeo video") : "✗ link not recognised (paste the address of a YouTube or Vimeo video)"; }
  function videosHTML() {
    var rows = W.videos.map(function (v, k) {
      var st = videoStatus(v.url);
      return '<div class="qb-vid"><label class="fld"><span>Link <small data-vs="' + k + '" class="' + (st.charAt(0) === "✗" ? "bad" : "good") + '">' + esc(st) + '</small></span><input type="url"' + tr("videos." + k + ".url") + ' maxlength="300" value="' + esc(v.url) + '" placeholder="https://vimeo.com/123456789 or https://youtu.be/…"></label>' +
        '<div class="grid2"><label class="fld"><span>Title <small>(optional)</small></span><input type="text"' + tr("videos." + k + ".title") + ' maxlength="120" value="' + esc(v.title) + '" placeholder="e.g. Christmas 2025, Villa Ephrussi"></label>' +
        '<label class="fld"><span>Small text <small>(optional)</small></span><input type="text"' + tr("videos." + k + ".sub") + ' maxlength="160" value="' + esc(v.sub) + '" placeholder="e.g. Highlight film"></label></div>' +
        '<div class="qb-act"><button class="btn ghost sm" type="button" data-act="vid-up" data-j="' + k + '"' + (k === 0 ? " disabled" : "") + '>&uarr; Up</button><button class="btn ghost sm" type="button" data-act="vid-down" data-j="' + k + '"' + (k === W.videos.length - 1 ? " disabled" : "") + '>&darr; Down</button><button class="btn danger sm" type="button" data-act="vid-del" data-j="' + k + '">Remove</button></div></div>';
    }).join("");
    return '<section class="cr-card"><h2>Videos</h2><p class="hint">Paste a YouTube or Vimeo link in each box: the quote shows the films you chose, in this order, in place of the wedding films. No video, no section.</p>' +
      '<label class="fld" style="max-width:420px;margin-bottom:12px"><span>Title of the section</span><input type="text"' + tr("videosTitle") + ' maxlength="60" value="' + esc(W.videosTitle) + '"></label>' +
      (rows || '<p class="empty">No video yet.</p>') + '<div class="acts"><button class="btn ghost" type="button" data-act="vid-add"' + (W.videos.length >= 8 ? " disabled" : "") + ">Add a video</button></div></section>";
  }
  function photosHTML() {
    return W.photos.map(function (p, i) {
      return '<figure class="qb-ph">' + thumb(p.src) + '<input type="text"' + tr("photos." + i + ".alt") + ' maxlength="140" value="' + esc(p.alt) + '" placeholder="Description (optional)" aria-label="Description of picture ' + (i + 1) + '">' +
        '<div class="qb-act"><button class="btn ghost sm" type="button" data-act="ph-cover" data-i="' + i + '" title="Use as cover photo">Cover</button><button class="btn ghost sm" type="button" data-act="ph-left" data-i="' + i + '" aria-label="Move earlier"' + (i === 0 ? " disabled" : "") + '>&larr;</button><button class="btn ghost sm" type="button" data-act="ph-right" data-i="' + i + '" aria-label="Move later"' + (i === W.photos.length - 1 ? " disabled" : "") + '>&rarr;</button><button class="btn danger sm" type="button" data-act="ph-del" data-i="' + i + '" aria-label="Remove">&times;</button></div></figure>';
    }).join("");
  }
  function libraryHTML() {
    var lib = window.CQ_LIBRARY; if (!lib || !libTarget) return "";
    var folders = Object.keys(lib), cur = W._folder && lib[W._folder] ? W._folder : folders[0];
    return '<div class="qb-lib"><div class="sh"><h3>' + (libTarget === "hero" ? "Pick the cover photo" : "Pick pictures for the mosaic") + '</h3><button class="btn ghost sm" type="button" data-act="lib-close">Done</button></div>' +
      '<label class="fld"><span>Folder of the site</span><select id="qbFolder">' + folders.map(function (f) { return '<option value="' + f + '"' + (f === cur ? " selected" : "") + ">" + esc(f) + " (" + lib[f].length + ")</option>"; }).join("") + "</select></label>" +
      '<div class="qb-libgrid">' + lib[cur].map(function (f) { var src = "assets/img/" + cur + "/" + f; return '<button type="button" class="qb-lt" data-act="lib-pick" data-src="' + esc(src) + '" title="' + esc(f) + '"><img loading="lazy" alt="' + esc(f) + '" src="' + esc(src) + '"></button>'; }).join("") + "</div></div>";
  }

  function formHTML() {
    var kinds = KINDS.map(function (k) { return '<option value="' + esc(k) + '"></option>'; }).join("");
    var heroBlock = W.hero ? '<div class="qb-hero">' + thumb(W.hero) + '<button class="btn danger sm" type="button" data-act="hero-del">Remove</button></div>' : '<p class="hint">No cover photo chosen: the standard photograph of the quotation is used.</p>';
    return '<div class="qb-main">' +
      (W._conv ? '<section class="cr-card"><div class="sh"><h2>Website quote opened for free editing</h2><span class="pill quote">Not saved yet</span></div><p class="hint">The quote the client built on the website is copied here: its collection is the package, every option / team member / extra it contains is a line you can change or remove, and the travel line is below. You can now change any price, add video upgrades the client can tick, set the travel amount… <strong>Nothing changes until you press Save</strong>; the client then keeps the <strong>same link</strong>, and it shows this version (the page uses the “custom quote” layout).</p></section>' : "") +
      '<section class="cr-card"><h2>The event</h2><div class="grid2">' +
        '<label class="fld"><span>Kind of event <small>(shown under the title)</small></span><input type="text" list="qbKinds"' + tr("kind") + ' maxlength="60" value="' + esc(W.kind) + '" placeholder="Christmas party, Bar Mitzvah…"><datalist id="qbKinds">' + kinds + "</datalist></label>" +
        '<label class="fld"><span>Prepared for <small>(name at the top of the page)</small></span><input type="text"' + tr("names") + ' maxlength="160" value="' + esc(W.names) + '" placeholder="e.g. Famille Cohen" required></label>' +
        '<label class="fld"><span>Client email</span><input type="email"' + tr("email") + ' value="' + esc(W.email) + '" placeholder="optional"></label>' +
        '<label class="fld"><span>Date of the event</span><input type="date"' + tr("date") + ' value="' + esc(W.date) + '"></label>' +
        '<label class="fld"><span>Venue</span><input type="text"' + tr("venue") + ' value="' + esc(W.venue) + '"></label>' +
        '<label class="fld"><span>Location</span><input type="text"' + tr("place") + ' value="' + esc(W.place) + '"></label></div>' +
      '<label class="fld" style="margin-top:14px"><span>Introduction <small>(under the title; empty = the usual thank-you sentence)</small></span><textarea rows="3" maxlength="1500"' + tr("lead") + ">" + esc(W.lead) + "</textarea></label></section>" +

      '<section class="cr-card"><h2>Film ' + esc(W.word || "package") + 's</h2><p class="hint">Up to ' + MAX_PKG + ". Each one has a name, a price and a description. The package marked <strong>For this client</strong> is the one that is charged in this quote; it is shown in yellow in the comparison, the others in white. The client can switch to another one on their page.</p>" +
      '<div class="grid2"><label class="fld" style="margin-bottom:14px"><span>What do you call them? <small>(package, collection, formula, option…)</small></span><input type="text"' + tr("word") + ' maxlength="20" value="' + esc(W.word) + '"></label>' +
      '<label class="fld" style="margin-bottom:14px"><span>Title of the section <small>(the big title above the film cards; empty = “' + esc(Q.filmTitle({ word: W.word, packages: W.packages })) + '”)</small></span><input type="text"' + tr("filmTitle") + ' maxlength="60" value="' + esc(W.filmTitle) + '" placeholder="' + esc(Q.filmTitle({ word: W.word, packages: W.packages })) + '"></label></div>' +
      '<div class="qb-pkgs">' + packagesHTML() + '</div><div class="acts"><button class="btn ghost" type="button" data-act="pkg-add"' + (W.packages.length >= MAX_PKG ? " disabled" : "") + ">Add a package</button></div></section>" +

      '<section class="cr-card"><h2>Comparison</h2><p class="hint">One row per thing included. Tick it in each package that has it; the small text next to the tick adds a detail (“3 h”, “× 3”…). The cards of the quote are built from these rows.</p>' +
      featuresHTML() + '<div class="acts"><button class="btn ghost" type="button" data-act="row-add"' + (W.features.length >= MAX_ROWS ? " disabled" : "") + ">Add a row</button></div></section>" +

      extraHTML() +

      '<section class="cr-card" id="qbPhoto"><h2>Photography collections</h2><p class="hint">Separate from the film: their own comparison under the film one, with a clear title. Each collection has its price, its description and, when travel is shown, its own travel costs (its own crew). Mark the one <strong>For this client</strong>, or <strong>No photography</strong>: the client can switch to another one, or remove it, on their page and send it back to you.' +
        (Q.photoReady() ? "" : " The website's photography collections can be written once in Settings: new quotes then start from them.") + "</p>" +
        phEditorHTML(W.photo, { chosen: true, travel: W.travelShow, mode: W.travelPriced ? "p" : W.travelTbc ? "tbc" : "inc", wp: W.wp, toggle: "Show the photography collections in this quote" }) + "</section>" +

      '<section class="cr-card"><h2>Video upgrades</h2><p class="hint">Everything the client can add to the chosen package: extra hours, a second shooter, a drone, a discount (negative price)… Each line is price × quantity. A new line is <strong>included in the quote by itself</strong> (it counts in the total) and the client can untick it on their page. Untick <strong>Validated by the client</strong> to only offer it: it is then listed with its price, and counts once the client ticks it. Use <strong>Listed in</strong> to choose the section: video upgrades, extra hands, “Your options”, “Go further” or “About privacy”. <strong>Add the website options</strong> lists everything the website quotation offers (they stay editable and removable).</p>' +
      (linesHTML() || '<p class="empty">No video upgrade yet.</p>') + '<div class="acts"><button class="btn ghost" type="button" data-act="line-add"' + (W.lines.length >= MAX_LINES ? " disabled" : "") + ">Add a video upgrade</button>" + '<button class="btn ghost" type="button" data-act="line-director"' + (W.lines.length >= MAX_LINES ? " disabled" : "") + ">Add the Film director upgrade</button>" + '<button class="btn ghost" type="button" data-act="line-super16"' + (W.lines.length >= MAX_LINES - 1 ? " disabled" : "") + ">Add the Super 16mm upgrade (+ Extra day)</button>" + '<button class="btn ghost" type="button" data-act="line-web">Add the website options</button></div></section>' +

      '<section class="cr-card"><h2>Travel and accommodation</h2><label class="qe-chk"><input type="checkbox"' + tr("travelShow") + (W.travelShow ? " checked" : "") + "> Show a travel / accommodation line in the quote</label>" +
      (W.travelShow ? (function () {
        var mode = W.travelPriced ? "p" : W.travelTbc ? "1" : "0", word = esc(W.word || "package");
        return '<div class="qb-trv" role="radiogroup" aria-label="Travel line" style="margin:10px 0 0"><label class="qe-chk"><input type="radio" name="qbTrv" data-trv="1"' + (mode === "1" ? " checked" : "") + '> <strong>To be confirmed</strong> <small>(“Travel fees and accommodation · TBC”, to be confirmed depending on the number of days and the dates; not in the total)</small></label>' +
          '<label class="qe-chk"><input type="radio" name="qbTrv" data-trv="0"' + (mode === "0" ? " checked" : "") + '> <strong>Included</strong> <small>(“Travel / accommodation · Included”: the client reads it as included in the total, without the amount)</small></label>' +
          '<label class="qe-chk"><input type="radio" name="qbTrv" data-trv="p"' + (mode === "p" ? " checked" : "") + '> <strong>Priced</strong> <small>(the costs are worked out: the client reads one line per part with its amount, all added to the total)</small></label></div>' +
          (mode === "1" ? "" : '<p class="hint" style="margin:8px 0 4px">The amounts are set <strong>in each ' + word + "</strong> above, since the crew (and so the flights and rooms) changes from one " + word + " to the next. The client reads the travel of the " + word + " they pick.</p>" +
            '<table class="qb-trvtab" style="border-collapse:collapse;font-size:.92em"><tbody id="qbTrvTab">' + travelTabRows() + "</tbody></table>");
      })() : "") +
      '<label class="fld" style="margin-top:10px"><span>Note under the title of the lines</span><textarea rows="2" maxlength="300"' + tr("note") + ">" + esc(W.note) + "</textarea></label>" +
      '<p class="hint" style="margin:8px 0 0">“To be confirmed” adds nothing to the total. “Included” adds the amount of the chosen ' + esc(W.word || "package") + ' to it without showing it (the client then reads the final total, all travel and accommodation included). “Priced” shows the flights, accommodation and local expenses of the chosen ' + esc(W.word || "package") + ' with their amounts and adds them to the total.</p></section>' +

      '<section class="cr-card"><h2>Pictures</h2><div id="qbUp" class="hint" role="status"></div>' +
      '<h3 class="qb-h3">Cover photo <small>(the big picture at the top of the quote)</small></h3>' + heroBlock +
      '<div class="qb-add"><label class="btn ghost sm qb-file">Upload from my computer<input type="file" accept="image/jpeg,image/png,image/webp" data-up="hero" hidden></label>' + (window.CQ_LIBRARY ? '<button class="btn ghost sm" type="button" data-act="lib-hero">Pick from the site</button>' : "") + "</div>" +
      '<h3 class="qb-h3">Mosaic of pictures</h3><label class="fld" style="max-width:420px;margin-bottom:12px"><span>Title of the mosaic</span><input type="text"' + tr("photosTitle") + ' maxlength="60" value="' + esc(W.photosTitle) + '"></label>' +
      '<div class="qb-phs">' + photosHTML() + "</div>" + (W.photos.length ? "" : '<p class="empty">No picture: the mosaic is not shown on the quote.</p>') +
      '<div class="qb-add"><label class="btn ghost sm qb-file">Upload pictures<input type="file" accept="image/jpeg,image/png,image/webp" multiple data-up="gallery" hidden></label>' + (window.CQ_LIBRARY ? '<button class="btn ghost sm" type="button" data-act="lib-gallery">Pick from the site</button>' : "") +
      '<span class="qb-url"><input type="url" id="qbUrl" placeholder="or paste an https:// picture link" aria-label="Picture link"><button class="btn ghost sm" type="button" data-act="url-add">Add</button></span></div>' +
      '<p class="hint" style="margin:8px 0 0">' + W.photos.length + " / " + MAX_PHOTOS + " pictures. Pictures you upload are resized (2000 px) and stored in your Supabase storage; they are visible to anyone who has the quote link.</p>" + libraryHTML() + "</section>" +

      '<section class="cr-card"><h2>Other sections</h2><label class="qe-chk"><input type="checkbox"' + tr("aboutOn") + (W.aboutOn ? " checked" : "") + "> Show the “About Chromata” section (Kevin and Laura, the film posters)</label>" +
      '<label class="fld" style="margin:10px 0 14px"><span>Text of the About section</span><textarea rows="6" maxlength="1500"' + tr("aboutText") + ">" + esc(W.aboutText || Q.ABOUT_GENERIC) + "</textarea></label>" +
      '<label class="qe-chk"><input type="checkbox"' + tr("films") + (W.films ? " checked" : "") + "> Also show the wedding films “Stories we filmed” (only used when you have not added a video below)</label></section>" +

      videosHTML() +

      '<section class="cr-card"><h2>Wedding planner rates <small>(private)</small></h2><label class="qe-chk"><input type="checkbox"' + tr("wp") + (W.wp ? " checked" : "") + '> <strong>Apply the wedding planner rates</strong> <small>(the same as on the planner quotation page: +10% on the ' + esc(W.word) + 's, the welcome event and the brunch, +5% on the options, the content creator and the privacy, +0% on the extra team and the extra hours; the +10% of the welcome event and the brunch is waived with Premium or Ultimate when both are chosen)</small></label>' +
        '<p class="hint" style="margin:8px 0 0">Your own prices stay as you typed them. The client only reads the prices with the rates inside, every total and every line updates by itself, and nothing on their page says that rates were applied. You can change the rate of each ' + esc(W.word) + " or line once this is ticked.</p></section>" +

      '<section class="cr-card"><h2>Issue date</h2><div class="grid2"><label class="fld"><span>Issued on</span><input type="date" id="qbIssued"' + tr("issued") + ' value="' + esc(W.issued) + '"></label><div class="fld"><span>&nbsp;</span><button class="btn ghost" type="button" data-act="today">Issue again today</button></div></div>' +
      '<p class="hint" id="qbValid" style="margin:8px 0 0"></p></section></div>';
  }

  function asideHTML() {
    var saved = !!W.id;
    return '<aside class="qb-side qe-prev" aria-live="polite"><h3>What the client sees</h3><div id="qbPrev"></div>' +
      '<div class="acts" style="margin-top:16px"><button class="btn" type="button" id="qbSave">' + (saved ? "Save and update the link" : "Save and create the link") + "</button></div>" +
      (saved && W.url ? '<div class="qb-links"><input id="qbLink" readonly value="' + esc(W.url) + '" aria-label="Client link"><div class="acts" style="margin-top:8px"><button class="btn ghost sm" type="button" data-act="copy">Copy link</button><a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(W.url) + '">Open the page</a>' +
        '<a class="btn ghost sm" target="_blank" rel="noopener" title="Opens the page and starts the PDF (choose Save as PDF)" href="' + esc(W.url.replace("#", "?pdf=1#")) + '">PDF</a><a class="btn ghost sm" href="#/project/' + W.id + '">Project</a></div></div>'
        : '<p class="hint" style="margin-top:14px">Saving creates the project and its private link. Nothing is sent to the client until you send them the link.</p>') + "</aside>";
  }

  function draw() {
    var y = window.scrollY;
    shell("tools", '<header class="top"><h1>' + (W.id ? "Custom quote" : "New custom quote") + '</h1><span class="acts">' + (W.id && W.url ? '<a class="btn" target="_blank" rel="noopener" href="' + esc(W.url) + '">Open the client’s page</a>' : "") + '<a class="btn ghost" href="#/tools">Back to Tools</a></span></header>' + (W.id ? selBox(byId(S.projects, W.id)) : "") + '<div class="qb-grid">' + formHTML() + asideHTML() + "</div>");
    wire(); paintPrev();
    window.scrollTo(0, y);
  }

  /* the live summary: the client's lines and total, and the validity */
  function paintPrev() {
    var el = $("#qbPrev"); if (!el) return;
    var d = toDef(), q = Q.customQuote(d), pk = (d.packages.filter(function (x) { return x.id === d.chosen; })[0]) || {}, tv = Q.customTravel(d);
    el.innerHTML = '<div class="sumcard">' + q.rows.map(function (x) { return '<div class="srow"><span class="sl">' + esc(x.l) + (x.s ? "<small>" + esc(x.s) + "</small>" : "") + '</span><span class="sr">' + (x.t === "tbc" ? "TBC" : x.t === "inc" ? "Included" : x.t === "opt" ? "Video upgrade · " + eur(x.p) : eur(x.p)) + "</span></div>"; }).join("") +
      '<div class="srow grand"><span class="sl">Total' + (tv.show ? (tv.tbc ? " · travel to be confirmed" : tv.amount > 0 ? " · travel included (" + eur(tv.amount) + ")" : " · travel included") : "") + '</span><span class="sr">' + eur(q.total) + "</span></div></div>" +
      '<p class="hint" style="margin:10px 0 0">' + esc(d.word) + " in this quote: <strong>" + esc(pk.name || "—") + "</strong>" +
        (d.photo.on ? "<br>Photography: <strong>" + esc(photoName(d) || "none") + "</strong>" : "") + "</p>" +
      (d.wp ? (function () { var b = Q.customQuote(Object.assign({}, d, { wp: false })); return '<div class="qe-priv"><strong>Private, never shown to the client</strong>Planner rates applied. Your prices: ' + eur(b.total) + "<br>With the rates (what the client reads): <b>" + eur(q.total) + "</b><br>Planner share: " + eur(q.total - b.total) + "</div>"; })() : "");
    var v = $("#qbValid"), until = Q.validUntil(W.issued);
    if (v) v.textContent = until ? "Valid for " + Q.VALID_DAYS + " days: until " + C.fmtDate(until) + (until < iso(new Date()) ? " (already expired: the client cannot sign online until you issue it again)" : ".") : "";
  }

  /* ---------------- pictures ---------------- */
  var upMsg = function (t, bad) { var e = $("#qbUp"); if (e) { e.textContent = t || ""; e.style.color = bad ? "var(--bad)" : ""; } };
  /* reads a picture, scales it down to 2000 px on its longest side, returns a JPEG (or PNG when it has transparency is not needed: photographs only) */
  function shrink(file, max) {
    return new Promise(function (res, rej) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { rej(new Error("“" + file.name + "”: only JPG, PNG or WebP pictures")); return; }
      if (file.size > 40 * 1024 * 1024) { rej(new Error("“" + file.name + "” is too large (40 MB max)")); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
        var cx = c.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) res(b); else rej(new Error("“" + file.name + "” could not be converted")); }, "image/jpeg", 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error("“" + file.name + "” could not be read as a picture")); };
      im.src = url;
    });
  }
  /* uploads the chosen files one after the other; target "hero" keeps only the first */
  function upload(files, target) {
    files = Array.prototype.slice.call(files);
    if (target === "hero") files = files.slice(0, 1);
    else files = files.slice(0, Math.max(0, MAX_PHOTOS - W.photos.length));
    if (!files.length) { upMsg(target === "hero" ? "" : "The mosaic already holds " + MAX_PHOTOS + " pictures.", true); return; }
    if (busy) return; busy = true;
    var n = 0, done = function () { busy = false; draw(); }, fails = [];
    (function next() {
      if (n >= files.length) {
        if (fails.length) toast(fails[0] + (fails.length > 1 ? " (and " + (fails.length - 1) + " more)" : ""), true);
        done(); return;
      }
      var f = files[n++];
      upMsg("Uploading " + n + " of " + files.length + "…");
      shrink(f, api.kind === "demo" ? 1400 : 2000).then(function (b) { return api.uploadImage(b); }).then(function (src) {
        if (target === "hero") W.hero = src; else W.photos.push({ src: src, alt: "" });
      }).catch(function (e) { fails.push(e && e.message ? e.message : "Upload failed"); }).then(next);
    })();
  }

  /* ---------------- events ---------------- */
  function wire() {
    var root = $(".qb-grid"); if (!root) return;
    root.addEventListener("input", onField); root.addEventListener("change", onField);
    root.addEventListener("click", onClick);
    $$("[data-up]", root).forEach(function (inp) { inp.addEventListener("change", function () { if (inp.files && inp.files.length) upload(inp.files, inp.getAttribute("data-up")); inp.value = ""; }); });
    var fo = $("#qbFolder"); if (fo) fo.onchange = function () { W._folder = fo.value; draw(); };
    var sv = $("#qbSave"); if (sv) sv.onclick = save;
  }
  function onField(e) {
    var t = e.target;
    if (t.closest && t.closest("#qbPhoto")) {   // the photography collections have their own editor
      var r = phField(W.photo, t);
      if (r === "draw" || r === "chosen") draw(); else if (r) { paintTravelTab(); paintPrev(); }
      return;
    }
    if (t.hasAttribute("data-chosen")) { W.packages.forEach(function (p, i) { if (i === +t.getAttribute("data-chosen")) W.chosen = p.id; }); $$(".qb-pkg").forEach(function (b, i) { b.classList.toggle("on", W.packages[i].id === W.chosen); }); paintPrev(); return; }
    if (t.hasAttribute("data-trv")) { var tv = t.getAttribute("data-trv"); W.travelPriced = tv === "p"; W.travelTbc = tv === "1"; draw(); return; }
    var path = t.getAttribute("data-b"); if (!path) return;
    var v = t.type === "checkbox" ? t.checked : t.value;
    if (t.type === "checkbox" && /\.on\.\d+$/.test(path)) v = t.checked ? 1 : 0;
    if ((/\.(price|qty)$/.test(path) || /\.days\.(off|from|max)$/.test(path) || /^extra\.prices\.\d+$/.test(path) || /^packages\.\d+\.travel\.(amount|flight|stay|local)$/.test(path) || /\.rate$/.test(path)) && (t.type === "number" || t.type === "select-one")) v = t.value === "" ? 0 : +t.value;
    var mt = /^packages\.(\d+)\.travel\.(amount|flight|stay|local)$/.exec(path);
    if (mt) {   // a package's travel costs: its own total and the summary under "Travel and accommodation" follow, without redrawing (the field keeps the focus)
      var tp = W.packages[+mt[1]]; if (!tp.travel) tp.travel = { amount: 0, flight: 0, stay: 0, local: 0 };
      tp.travel[mt[2]] = v;
      var ts = $("#qbTrvSum" + mt[1]); if (ts) ts.textContent = eur(pkgTravelSum(tp));
      var tt = $("#qbTrvTab" + mt[1]); if (tt) tt.textContent = eur(W.travelPriced ? pkgTravelSum(tp) : +tp.travel.amount || 0);
      paintPrev(); return;
    }
    var md = /^lines\.(\d+)\.days$/.exec(path);
    if (md) { W.lines[+md[1]].days = t.checked ? { from: 2, off: 20, max: Q.DAYS_MAX, extra: false } : null; if (t.checked) { W.lines[+md[1]].unit = "day"; W.lines[+md[1]].qty = Math.min(W.lines[+md[1]].qty || 1, Q.DAYS_MAX); } draw(); return; }
    var mm = /^lines\.(\d+)\.days\.max$/.exec(path);
    if (mm) { var ln = W.lines[+mm[1]]; ln.days.max = +t.value; ln.qty = Math.min(ln.qty || 1, ln.days.max); draw(); return; }
    if (/\.(card|band)$/.test(path) || path === "extra.on" || path === "travelShow" || path === "wp") { setPath(path, v); draw(); return; }
    setPath(path, v);
    var mv = /^videos\.(\d+)\.url$/.exec(path);
    if (mv) { var vs = $('[data-vs="' + mv[1] + '"]'); if (vs) { var stt = videoStatus(v); vs.textContent = stt; vs.className = stt.charAt(0) === "✗" ? "bad" : "good"; } }
    var m = /^packages\.(\d+)\.name$/.exec(path);
    if (m) { var th = $('[data-th="' + m[1] + '"]'); if (th) th.textContent = v; }
    paintPrev();
  }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var x = arr[i]; arr[i] = arr[j]; arr[j] = x; }
  function onClick(e) {
    var pb = e.target.closest("[data-phact]");
    if (pb) { if (phAction(W.photo, pb)) draw(); return; }
    var b = e.target.closest("[data-act]"); if (!b) return;
    var act = b.getAttribute("data-act"), i = +b.getAttribute("data-i"), j = +b.getAttribute("data-j");
    var P = W.packages, F = W.features;
    switch (act) {
      case "pkg-add": if (P.length >= MAX_PKG) return; P.push({ id: newPkgId(), name: "Package " + (P.length + 1), sub: "", price: 0, travel: { amount: 0, flight: 0, stay: 0, local: 0 } }); W.extra.prices.push(0); F.forEach(function (f) { f.on.push(0); f.d.push(""); }); break;
      case "pkg-del":
        if (P.length < 2) return;
        if (!confirm("Remove the package “" + P[i].name + "”? Its column disappears from the comparison.")) return;
        if (W.chosen === P[i].id) W.chosen = P[i === 0 ? 1 : 0].id;
        P.splice(i, 1); W.extra.prices.splice(i, 1); F.forEach(function (f) { f.on.splice(i, 1); f.d.splice(i, 1); }); break;
      case "pkg-left": case "pkg-right": var dd = act === "pkg-left" ? -1 : 1; move(P, i, dd); move(W.extra.prices, i, dd); F.forEach(function (f) { move(f.on, i, dd); move(f.d, i, dd); }); break;
      case "row-add": if (F.length >= MAX_ROWS) return; F.push({ k: "", on: P.map(function () { return 1; }), d: P.map(function () { return ""; }) }); break;
      case "row-del": F.splice(j, 1); break;
      case "row-up": move(F, j, -1); break;
      case "row-down": move(F, j, 1); break;
      case "line-web": {   // every option of the website quotation (extra hands, options, welcome event, brunch, creator, privacy), nothing ticked but "You can share everything"
        var have = {}; W.lines.forEach(function (l) { have[l.name] = 1; });
        Q.webToCustom(Q.blank()).lines.forEach(function (l) { if (!have[l.name] && W.lines.length < MAX_LINES) { l.incText = ""; W.lines.push(l); } });
        break; }
      case "line-director": if (W.lines.length >= MAX_LINES) return; W.lines.push(directorLine()); break;
      case "line-super16": if (W.lines.length >= MAX_LINES - 1) return; W.lines.push(super16ExtraLine(), super16Line()); break;
      case "vid-add": if (W.videos.length >= 8) return; W.videos.push({ url: "", title: "", sub: "" }); break;
      case "vid-del": W.videos.splice(j, 1); break;
      case "vid-up": move(W.videos, j, -1); break;
      case "vid-down": move(W.videos, j, 1); break;
      case "line-add": if (W.lines.length >= MAX_LINES) return; W.lines.push({ name: "", sub: "", price: 0, qty: 1, unit: "", on: true, card: true, group: "", incText: "" }); break;   // included in the quote by itself; the client can untick it
      case "line-del": W.lines.splice(j, 1); break;
      case "line-up": move(W.lines, j, -1); break;
      case "line-down": move(W.lines, j, 1); break;
      case "ph-cover": W.hero = W.photos[i].src; break;
      case "ph-left": move(W.photos, i, -1); break;
      case "ph-right": move(W.photos, i, 1); break;
      case "ph-del": W.photos.splice(i, 1); break;
      case "hero-del": W.hero = ""; break;
      case "lib-hero": libTarget = "hero"; break;
      case "lib-gallery": libTarget = "gallery"; break;
      case "lib-close": libTarget = ""; break;
      case "lib-pick":
        var src = b.getAttribute("data-src");
        if (libTarget === "hero") { W.hero = src; libTarget = ""; }
        else if (W.photos.length < MAX_PHOTOS && !W.photos.some(function (p) { return p.src === src; })) { W.photos.push({ src: src, alt: "" }); b.classList.add("picked"); upMsg(W.photos.length + " / " + MAX_PHOTOS + " pictures in the mosaic"); paintPhotosOnly(); return; }
        else { upMsg(W.photos.length >= MAX_PHOTOS ? "The mosaic is full." : "This picture is already in the mosaic.", true); return; }
        break;
      case "url-add":
        var u = Q.safeImg(($("#qbUrl").value || "").trim());
        if (!u) { toast("Paste a picture link that starts with https://", true); return; }
        if (W.photos.length >= MAX_PHOTOS) { toast("The mosaic is full", true); return; }
        W.photos.push({ src: u, alt: "" }); break;
      case "today": W.issued = iso(new Date()); break;
      case "copy": (navigator.clipboard ? navigator.clipboard.writeText(W.url) : Promise.reject()).then(function () { toast("Link copied"); }, function () { prompt("Copy this link:", W.url); }); return;
      default: return;
    }
    draw();
  }
  /* picking several pictures in the library keeps the panel open: only refresh the mosaic below it */
  function paintPhotosOnly() { var box = $(".qb-phs"); if (box) box.innerHTML = photosHTML(); var e = $(".qb-phs + .empty"); if (e) e.remove(); }

  /* ---------------- save ---------------- */
  function nonce() {
    var a = new Uint8Array(12), s = "";
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += "0123456789abcdefghijklmnopqrstuvwxyz"[a[i] % 36];
    return s;
  }
  /* the photography collection of a definition ("" = none), and the project's "collection" text: the film package, plus the photography */
  /* the photography collections in the quote, by name ("Essential + Signature"; "" = none) */
  var photoNames = function (d) { return d.photo && d.photo.on ? Q.photoList(d.photo, d.photo.chosen).map(function (k) { return k.name; }) : []; };
  var photoName = function (d) { return photoNames(d).join(" + "); };
  var collectionOf = function (d, pk) { return pk && pk.name ? pk.name + photoNames(d).map(function (n) { return " + Photography · " + n; }).join("") : null; };
  /* ---------------- what the client sent back for review (package + video upgrades picked on the quote page) ---------------- */
  function selInfo(p) {
    if (!p || !p.client_selection || typeof p.client_selection !== "object") return null;
    /* a website quote has no stored definition: it is rebuilt from its choices (the same list the client ticked on their page) */
    var def = p.quote_custom || (A.quoteEditor && A.quoteEditor.toCustom ? A.quoteEditor.toCustom(p) : null); if (!def) return null;
    var d = Q.customClean(def), s = Q.customSelNorm(d, p.client_selection), idx = Q.customUpIdx(d);
    var v = Q.customView(d, s), q = Q.customQuote(v), before = Q.customQuote(d);
    var after = { chosen: v.chosen, ups: idx.filter(function (i) { return v.lines[i].on; }), days: s.days, photo: s.photo };
    /* an upgrade sold per day says its number of days */
    var nameOf = function (L) { return function (i) { var l = L[i]; return l.days ? l.name + " × " + l.qty + (l.qty > 1 ? " days" : " day") : l.name; }; };
    return { d: d, v: v, q: q, before: before, same: Q.sameSel(Q.customSelOf(d), after),
      pk: v.packages.filter(function (x) { return x.id === v.chosen; })[0] || {}, pk0: d.packages.filter(function (x) { return x.id === d.chosen; })[0] || {},
      ups: after.ups.map(nameOf(v.lines)), ups0: Q.customSelOf(d).ups.map(nameOf(d.lines)), ph: photoName(v), ph0: photoName(d), phOn: !!d.photo.on };
  }
  function selBox(p) {
    var i = selInfo(p); if (!i) return "";
    var when = p.client_selection_at ? new Date(p.client_selection_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "", who = p.client_selection.email ? " by " + esc(p.client_selection.email) : "";
    return '<section class="cr-card qb-selbox"><div class="sh"><h2>The client sent a selection</h2><span class="pill quote">To review</span></div>' +
      '<p class="hint">Sent' + (when ? " on " + esc(when) : "") + who + ". Nothing changes in the quote until you apply it.</p>" +
      '<ul class="qb-sel"><li><span>' + esc(i.d.word || "Package") + '</span><strong>' + esc(i.pk.name || "") + "</strong>" + (i.pk.id !== i.pk0.id ? "<small>was " + esc(i.pk0.name || "") + "</small>" : "<small>unchanged</small>") + "</li>" +
      (i.phOn ? "<li><span>Photography</span><strong>" + esc(i.ph || "none") + "</strong><small>" + (i.ph === i.ph0 ? "unchanged" : "was " + esc(i.ph0 || "none")) + "</small></li>" : "") +
      "<li><span>Video upgrades</span><strong>" + (i.ups.length ? esc(i.ups.join(", ")) : "none") + "</strong><small>" + (JSON.stringify(i.ups) === JSON.stringify(i.ups0) ? "unchanged" : "was " + (i.ups0.length ? esc(i.ups0.join(", ")) : "none")) + "</small></li>" +
      "<li><span>Total</span><strong>" + eur(i.q.total) + "</strong><small>" + (i.q.total === i.before.total ? "unchanged" : "was " + eur(i.before.total)) + "</small></li></ul>" +
      '<div class="acts"><button class="btn" type="button" data-selact="apply" data-id="' + p.id + '">Apply to the quote</button><button class="btn ghost" type="button" data-selact="dismiss" data-id="' + p.id + '">Dismiss</button></div></section>';
  }
  function applySel(p, dismiss) {
    var i = selInfo(p); if (!i) return;
    var contracts = S.contracts.filter(function (c) { return c.project_id === p.id && (c.status === "sent" || c.status === "signed"); });
    if (!dismiss && !p.quote_custom && !confirm("Applying the client’s selection turns this website quote into a free quote (editable in the quote builder, with every option listed). Continue?")) return;
    if (!dismiss && contracts.length && !confirm("A contract was already " + (contracts.some(function (c) { return c.status === "signed"; }) ? "signed" : "sent") + " for this project. It keeps its own amount (" + C.money(contracts[0].amount) + "); only the quote changes. Apply anyway?")) return;
    if (dismiss && !confirm("Dismiss the client’s selection without applying it?")) return;
    var row = { id: p.id, client_selection: null, client_selection_at: null };
    if (!dismiss) {
      var d = i.v; delete d.names; delete d.date; delete d.place; delete d.venue; delete d.planner;
      row.quote_custom = d; row.total = i.q.total; row.travel_fees = i.q.travel; row.quote_lines = i.q.rows; row.collection = collectionOf(d, i.pk); row.quote_verified = true;
    }
    api.saveProject(row).then(function () {
      return A.reload().then(function () { toast(dismiss ? "Selection dismissed" : "Selection applied: the client’s link shows it and they can now sign"); A.render(); });
    }).catch(fail);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-selact]"); if (!b) return;
    var p = byId(S.projects, b.getAttribute("data-id")); if (p) applySel(p, b.getAttribute("data-selact") === "dismiss");
  });
  A.selBox = selBox;

  function save() {
    var names = String(W.names).trim();
    if (names.length < 2) { toast("Fill in “Prepared for” (the name shown at the top)", true); return; }
    var d = toDef(), q = Q.customQuote(d), pk = d.packages.filter(function (x) { return x.id === d.chosen; })[0];
    if (!(q.total > 0)) { toast("Enter a price for the package of this client", true); return; }
    if (W.email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(W.email.trim())) { toast("The client’s email does not look right", true); return; }
    var p = W.id ? byId(S.projects, W.id) : null;
    var contracts = p ? S.contracts.filter(function (c) { return c.project_id === p.id && (c.status === "sent" || c.status === "signed"); }) : [];
    if (contracts.length && !confirm("A contract was already " + (contracts.some(function (c) { return c.status === "signed"; }) ? "signed" : "sent") + " for this project. It keeps its own amount (" + C.money(contracts[0].amount) + "); only the quote changes. Save anyway?")) return;
    var row = { couple_names: names, couple_email: String(W.email).trim() || null, wedding_date: W.date || null, venue: String(W.venue).trim() || null, location: String(W.place).trim() || null,
      collection: collectionOf(d, pk), total: q.total, travel_fees: q.travel, quote_lines: q.rows, quote_custom: d, quote_verified: true };
    var day = /^\d{4}-\d{2}-\d{2}$/.test(W.issued) ? W.issued : iso(new Date()), reissued = false;
    /* an expired quote is locked on the client's page (no change, no sending, no signing): saving an update issues it again today */
    if (p && Q.validUntil(day) < iso(new Date())) { day = iso(new Date()); W.issued = day; reissued = true; }
    if (!p || day !== issuedOf(p)) row.quote_issued_at = day + "T12:00:00Z";
    if (p) row.id = p.id;
    var ref = (p && p.quote_ref) || nonce();
    if (!p || !p.quote_ref) row.quote_ref = ref;
    if (!p || !p.quote_ref || p._linkDerived || !p.proposal_url || !/^https?:\/\//.test(p.proposal_url)) row.proposal_url = new URL(Q.customLink(ref, names), location.href).href;   // (also repairs a project whose link was lost)
    if (!p) { row.status = "quote"; row.quote_sent_at = new Date().toISOString(); }
    var btn = $("#qbSave"); btn.disabled = true;
    api.saveProject(row).then(function (saved) {
      return A.reload().then(function () {
        toast(p ? "Quote saved: the client’s link is up to date" + (reissued ? " (it had expired: issued again today, valid 14 days)" : "") : "Quote saved: the client’s link is ready");
        var h = "#/tools/quote/" + saved.id;
        if (location.hash === h) A.render(); else location.hash = h;
      });
    }).catch(function (e) {
      btn.disabled = false;
      if (/column|schema cache/i.test(e && e.message || "")) toast("Run the updated docs/crm/schema.sql in Supabase first (new column for custom quotes)", true); else fail(e);
    });
  }
})();
