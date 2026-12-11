/* Chromata CRM — back office core: state, login (+2FA), dashboard, calendar, projects, contracts, payments.
   Contacts, tracker, accounting and settings live in crm-views.js (they register themselves on CRMApp.views). */
(function () {
  "use strict";
  var C = window.CRMContract, T = window.CRMTools, D = window.CRMData, api = D.backend;
  var esc = C.esc, eur = C.eur;
  var app = document.getElementById("app");
  var S = { projects: [], contracts: [], payments: [], contacts: [], expenses: [], settings: {}, user: null, mfa: null, month: new Date(), q: "", filter: "all", editingContract: null };

  /* project pipeline: lead > quote sent > awaiting signature > awaiting payment > booked > delivered (or declined) */
  var ST = {
    lead: { label: "Lead", g: "quote", cal: "quote" }, quote: { label: "Quote sent", g: "quote", cal: "quote" }, signature: { label: "Awaiting signature", g: "quote", cal: "quote" },
    payment: { label: "Awaiting payment", g: "pay", cal: "signed" }, booked: { label: "Booked", g: "signed", cal: "signed" }, delivered: { label: "Delivered", g: "signed", cal: "signed" },
    declined: { label: "Declined", g: "declined", cal: "declined" }
  };
  var CSTATUS = { draft: "Draft", sent: "Sent, awaiting signature", signed: "Signed" };
  var FOLLOWUP_DAYS = 5;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function iso(d) { var m = d.getMonth() + 1, x = d.getDate(); return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (x < 10 ? "0" : "") + x; }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }
  function toast(t, bad) { var el = document.createElement("div"); el.className = "cr-toast" + (bad ? " bad" : ""); el.textContent = t; document.body.appendChild(el); setTimeout(function () { el.remove(); }, 3200); }
  function fail(e) { toast(e && e.message ? e.message : "Something went wrong", true); }
  function pill(st) { var s = ST[st] || ST.lead; return '<span class="pill ' + s.g + '">' + s.label + "</span>"; }
  var isSigned = function (st) { return st === "payment" || st === "booked" || st === "delivered"; };
  function signLink(c) { return location.origin + location.pathname.replace(/[^/]*$/, "") + "sign.html#" + c.token; }
  function daysAgo(ts) { return ts ? Math.floor((Date.now() - new Date(ts).getTime()) / 864e5) : 0; }

  function reload() {
    return Promise.all([api.projects(), api.contracts(), api.payments(), api.settings(), api.contacts(), api.expenses(), api.quoteViews ? api.quoteViews() : []]).then(function (r) {
      /* a custom quote always has its client link: rebuilt from its reference if the project lost it (the builder saves it back) */
      (r[0] || []).forEach(function (p) { if (p.quote_custom && p.quote_ref && !p.proposal_url) { try { p.proposal_url = new URL(CQ.customLink(p.quote_ref, p.couple_names || ""), location.href).href; p._linkDerived = true; } catch (e) {} } });
      S.projects = r[0]; S.contracts = r[1]; S.payments = r[2]; S.settings = r[3] || {}; S.contacts = r[4]; S.expenses = r[5]; S.opens = r[6] || [];
      /* the website's photography collections (Settings): the quote editors, new custom quotes and the price list for the database read them */
      if (window.CQ && CQ.setPhotoCatalog) CQ.setPhotoCatalog(S.settings.quote_photo || "");
    });
  }

  /* ---------------- login / 2FA ---------------- */
  function loginView() {
    var demo = api.kind === "demo";
    app.innerHTML = '<div class="cr-login"><form id="lg" class="cr-card"><img src="assets/img/logo-mark.png" alt="" width="34" height="68"><h1>Back office</h1>' +
      (demo ? '<p class="note"><strong>Demo mode.</strong> The database is not connected yet, so everything you enter stays in this browser only. See <code>docs/crm/SETUP.md</code> to connect it.</p>'
            : '<label class="fld"><span>Email</span><input id="lgE" type="email" autocomplete="username" required></label><label class="fld"><span>Password</span><input id="lgP" type="password" autocomplete="current-password" required></label>') +
      '<p class="err" id="lgErr" role="alert"></p><button class="btn" type="submit">' + (demo ? "Open the demo" : "Sign in") + "</button></form></div>";
    $("#lg").addEventListener("submit", function (e) {
      e.preventDefault();
      api.signIn(demo ? "" : $("#lgE").value.trim(), demo ? "" : $("#lgP").value).then(boot).catch(function (x) { $("#lgErr").textContent = x.message; });
    });
  }
  function mfaView() {
    app.innerHTML = '<div class="cr-login"><form id="mf" class="cr-card"><img src="assets/img/logo-mark.png" alt="" width="34" height="68"><h1>Two-step check</h1>' +
      '<p class="hint">Open your authenticator app and type the 6-digit code for Chromata.</p><label class="fld"><span>Code</span><input id="mfC" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required autofocus></label>' +
      '<p class="err" id="mfErr" role="alert"></p><button class="btn" type="submit">Verify</button><button class="btn ghost" id="mfOut" type="button">Sign out</button></form></div>';
    $("#mfOut").onclick = function () { api.signOut().then(boot); };
    $("#mf").addEventListener("submit", function (e) {
      e.preventDefault();
      api.mfa.challenge($("#mfC").value).then(boot).catch(function (x) { $("#mfErr").textContent = x.message; });
    });
  }

  /* ---------------- shell ---------------- */
  var NAV = [["dashboard", "Dashboard"], ["calendar", "Calendar"], ["projects", "Projects"], ["tracker", "Tracker"], ["contacts", "Contacts"], ["contracts", "Contracts"], ["accounting", "Accounting"], ["tools", "Tools"], ["settings", "Settings"]];
  function shell(active, inner) {
    var nav = NAV.map(function (n) { return '<a href="#/' + n[0] + '" class="' + (active === n[0] ? "on" : "") + '">' + n[1] + "</a>"; }).join("");
    app.innerHTML = '<div class="cr-shell"><aside class="cr-side"><div class="brand"><img src="assets/img/logo-mark.png" alt="" width="22" height="44"><span>Chromata<br>back office</span></div><nav>' + nav +
      '</nav><div class="who"><span>' + esc(S.user.email) + '</span><button id="out" type="button">Sign out</button></div></aside><main class="cr-main">' +
      (api.kind === "demo" ? '<div class="demo-bar">Demo mode: data stays in this browser only.</div>' : "") + inner + "</main></div>";
    $("#out").addEventListener("click", function () { api.signOut().then(boot); });
  }

  /* ---------------- dashboard ---------------- */
  function dashboard() {
    var today = iso(new Date()), P = S.projects, year = String(new Date().getFullYear());
    var open = P.filter(function (p) { return ST[p.status] && ST[p.status].g === "quote"; }).length;
    var booked = P.filter(function (p) { return isSigned(p.status); });
    var val = booked.reduce(function (s, p) { return s + (+p.total || 0); }, 0);
    var upcoming = P.filter(function (p) { return p.wedding_date && p.wedding_date >= today && p.status !== "declined"; }).sort(function (a, b) { return a.wedding_date < b.wedding_date ? -1 : 1; }).slice(0, 8);
    var row = function (href, d, t, sub, right) { return '<a class="row" href="' + href + '"><span class="d">' + d + '</span><span class="t">' + esc(t) + "<small>" + esc(sub || "") + "</small></span>" + right + "</a>"; };
    var list = upcoming.length ? upcoming.map(function (p) { return row("#/project/" + p.id, esc(C.fmtDate(p.wedding_date)), p.couple_names, p.venue || p.location, pill(p.status)); }).join("") : '<p class="empty">No upcoming dates yet.</p>';
    var waiting = S.contracts.filter(function (c) { return c.status === "sent"; });
    var wl = waiting.length ? waiting.map(function (c) { var p = byId(S.projects, c.project_id) || {}; return row("#/project/" + c.project_id, "", p.couple_names || "", c.title, '<span class="pill quote">Awaiting signature</span>'); }).join("") : '<p class="empty">No contract is waiting for a signature.</p>';
    var fu = P.filter(function (p) { return p.status === "quote" && daysAgo(p.quote_sent_at) >= FOLLOWUP_DAYS; });
    var fl = fu.length ? fu.map(function (p) { return row("#/project/" + p.id, daysAgo(p.quote_sent_at) + " days", p.couple_names, "Quote sent " + C.fmtDate(p.quote_sent_at.slice(0, 10)), '<span class="pill quote">Chase</span>'); }).join("") : '<p class="empty">No quote is waiting for an answer.</p>';
    var od = S.payments.filter(function (x) { return !x.paid_at && x.due_date < today; });
    var odl = od.length ? od.map(function (x) { var p = byId(S.projects, x.project_id) || {}; return row("#/project/" + x.project_id, "Due " + esc(C.fmtDate(x.due_date)), p.couple_names || "", x.label, '<span class="am">' + eur(x.amount) + '</span><span class="pill declined">Overdue</span>'); }).join("") : '<p class="empty">No overdue payment.</p>';
    var web = P.filter(function (p) { return p.quote_ref && !p.quote_custom && p.status === "quote" && daysAgo(p.created_at) <= 14; }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    var wl2 = web.length ? web.map(function (p) { return row("#/project/" + p.id, daysAgo(p.created_at) === 0 ? "Today" : daysAgo(p.created_at) + " d ago", p.couple_names, [p.wedding_date ? C.fmtDate(p.wedding_date) : "No date", p.venue].filter(Boolean).join(" · "), '<span class="am">' + (p.total ? eur(p.total) : "") + '</span><span class="pill ' + (p.quote_validated_at ? "signed" : "quote") + '">' + (p.quote_validated_at ? "Validated" : "To validate") + "</span>"); }).join("") : '<p class="empty">No quote received from the website in the last two weeks.</p>';
    var selp = P.filter(function (p) { return p.client_selection && p.client_selection_at; }).sort(function (a, b) { return a.client_selection_at < b.client_selection_at ? 1 : -1; });
    var rev = S.payments.filter(function (x) { return x.paid_at && x.paid_at.slice(0, 4) === year; }).reduce(function (s, x) { return s + (+x.amount || 0); }, 0);
    var exp = S.expenses.filter(function (x) { return (x.spent_on || "").slice(0, 4) === year; }).reduce(function (s, x) { return s + (+x.amount || 0); }, 0);
    shell("dashboard", '<header class="top"><h1>Dashboard</h1><a class="btn" href="#/new">New project</a></header>' +
      '<div class="stats"><div><b>' + open + "</b><span>Open leads and quotes</span></div><div><b>" + booked.length + "</b><span>Signed dates</span></div><div><b>" + eur(val) + "</b><span>Signed value</span></div><div><b>" + P.filter(function (p) { return p.status === "declined"; }).length + "</b><span>Declined</span></div></div>" +
      '<div class="stats s3"><div><b>' + eur(rev) + "</b><span>Revenue " + year + "</span></div><div><b>" + eur(exp) + "</b><span>Expenses " + year + "</span></div><div><b>" + eur(rev - exp) + "</b><span>Profit " + year + "</span></div></div>" +
      (selp.length ? '<section class="cr-card"><h2>Client selections to review</h2>' + selp.map(function (p) { return row("#/project/" + p.id, daysAgo(p.client_selection_at) === 0 ? "Today" : daysAgo(p.client_selection_at) + " d ago", p.couple_names, "The client chose a package and video upgrades", '<span class="am">' + (p.total ? eur(p.total) : "") + '</span><span class="pill quote">To review</span>'); }).join("") + "</section>" : "") +
      '<section class="cr-card"><h2>New quotes from the website</h2>' + wl2 + "</section>" +
      '<div class="two"><section class="cr-card"><h2>Next dates</h2>' + list + '</section><section class="cr-card"><h2>Waiting for a signature</h2>' + wl + "</section></div>" +
      '<div class="two"><section class="cr-card"><h2>Follow-ups · quotes awaiting an answer</h2>' + fl + '</section><section class="cr-card"><h2>Overdue payments</h2>' + odl + "</section></div>");
  }

  /* ---------------- calendar ---------------- */
  function calendar() {
    var m = new Date(S.month.getFullYear(), S.month.getMonth(), 1), first = (m.getDay() + 6) % 7, days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    var cells = "", today = iso(new Date());
    var fuByDay = {}; S.projects.forEach(function (p) { if (p.status === "quote" && p.quote_sent_at) { var d = new Date(p.quote_sent_at); d.setDate(d.getDate() + FOLLOWUP_DAYS); (fuByDay[iso(d)] = fuByDay[iso(d)] || []).push(p); } });
    for (var i = 0; i < first; i++) cells += '<div class="cell off"></div>';
    for (var d = 1; d <= days; d++) {
      var key = m.getFullYear() + "-" + ("0" + (m.getMonth() + 1)).slice(-2) + "-" + ("0" + d).slice(-2);
      var ps = S.projects.filter(function (p) { return p.wedding_date === key; });
      var pays = S.payments.filter(function (x) { return !x.paid_at && x.due_date === key; });
      var clash = ps.filter(function (p) { return p.status !== "declined"; }).length > 1;
      cells += '<div class="cell' + (key === today ? " today" : "") + (clash ? " clash" : "") + '"><i>' + d + "</i>" +
        ps.map(function (p) { return '<a class="chip ' + ST[p.status].cal + '" href="#/project/' + p.id + '" title="' + esc(ST[p.status].label + " · " + p.couple_names) + '">' + esc(p.couple_names) + "</a>"; }).join("") +
        pays.map(function (x) { var p = byId(S.projects, x.project_id) || {}; return '<a class="chip due" href="#/project/' + x.project_id + '" title="' + esc(x.label) + '">&euro; ' + esc(p.couple_names || "") + "</a>"; }).join("") +
        (fuByDay[key] || []).map(function (p) { return '<a class="chip fu" href="#/project/' + p.id + '" title="Follow up on the quote">&#8635; ' + esc(p.couple_names) + "</a>"; }).join("") +
        (clash ? '<em title="Two live projects on the same date">Date clash</em>' : "") + "</div>";
    }
    var label = m.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    var feed = api.kind === "supabase" && S.settings.calendar_token ? CRM_CONFIG.url.replace(/\/$/, "") + "/functions/v1/calendar-feed?token=" + S.settings.calendar_token : "";
    shell("calendar", '<header class="top"><h1>Calendar</h1><div class="mnav"><button id="pm" type="button" aria-label="Previous month">&lsaquo;</button><strong>' + label + '</strong><button id="nm" type="button" aria-label="Next month">&rsaquo;</button><button id="tm" type="button" class="ghost">Today</button></div></header>' +
      '<div class="legend"><span class="chip quote">Option: lead, quote, awaiting signature</span><span class="chip signed">Signed</span><span class="chip declined">Declined</span><span class="chip due">Payment due</span><span class="chip fu">Follow-up</span></div>' +
      '<div class="cal"><div class="dow">' + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (x) { return "<b>" + x + "</b>"; }).join("") + "</div><div class=\"grid\">" + cells + "</div></div>" +
      '<section class="cr-card" style="margin-top:18px"><h2>Your Google or Apple calendar</h2>' +
      (api.kind === "supabase" ? (feed ? '<p class="hint">Subscribe once and every option, signed date, payment due and follow-up appears in your own calendar, kept up to date. Google Calendar: <em>Other calendars &gt; From URL</em>, paste the link. Apple Calendar: <em>File &gt; New Calendar Subscription</em>. Keep this link private.</p><div class="inl"><input id="feedUrl" readonly value="' + esc(feed) + '"><button class="btn ghost" id="feedCopy" type="button">Copy link</button></div>'
        : '<p class="hint">Create your private subscription link (it needs the calendar function from docs/crm/SETUP.md, step 6).</p>') +
        '<div class="acts"><button class="btn ghost" id="feedGen" type="button">' + (feed ? "Make a new link (the old one stops working)" : "Create my private link") + "</button>" : '<p class="hint">Available once the database is connected.</p><div class="acts">') +
      '<button class="btn ghost" id="icsDl" type="button">Download .ics</button></div></section>');
    $("#pm").onclick = function () { S.month = new Date(m.getFullYear(), m.getMonth() - 1, 1); calendar(); };
    $("#nm").onclick = function () { S.month = new Date(m.getFullYear(), m.getMonth() + 1, 1); calendar(); };
    $("#tm").onclick = function () { S.month = new Date(); calendar(); };
    $("#icsDl").onclick = function () { T.download("chromata-calendar.ics", T.buildICS(T.projectEvents(S.projects, S.payments, FOLLOWUP_DAYS), "Chromata CRM"), "text/calendar;charset=utf-8"); };
    var g = $("#feedGen"); if (g) g.onclick = function () {
      if (feed && !confirm("The previous link will stop working. Continue?")) return;
      api.saveSettings({ calendar_token: D.token("") }).then(reload).then(calendar).then(function () { toast("New calendar link created"); }).catch(fail);
    };
    var cp = $("#feedCopy"); if (cp) cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(feed) : Promise.reject()).then(function () { toast("Link copied"); }, function () { $("#feedUrl").select(); }); };
  }

  /* ---------------- projects list ---------------- */
  function projects() {
    var q = S.q.toLowerCase();
    var groups = { open: function (p) { return ST[p.status].g === "quote"; }, signed: function (p) { return isSigned(p.status); }, declined: function (p) { return p.status === "declined"; } };
    var rows = S.projects.filter(function (p) {
      return (S.filter === "all" || groups[S.filter](p)) && (!q || [p.couple_names, p.venue, p.location, p.planner_name, p.planner_company].join(" ").toLowerCase().indexOf(q) > -1);
    }).sort(function (a, b) { return (a.wedding_date || "9999") < (b.wedding_date || "9999") ? -1 : 1; });
    var tabs = [["all", "All"], ["open", "Leads & quotes"], ["signed", "Signed"], ["declined", "Declined"]].map(function (t) { return '<button type="button" data-f="' + t[0] + '" class="' + (S.filter === t[0] ? "on" : "") + '">' + t[1] + "</button>"; }).join("");
    /* the ticked projects (kept while you search or change tab); forget the ones that no longer exist */
    S.sel = S.sel || {};
    Object.keys(S.sel).forEach(function (id) { if (!byId(S.projects, id)) delete S.sel[id]; });
    shell("projects", '<header class="top"><h1>Projects</h1><a class="btn" href="#/new">New project</a></header><div class="bar"><div class="tabs">' + tabs +
      '</div><input id="q" type="search" placeholder="Search couple, venue, planner…" value="' + esc(S.q) + '"></div><section class="cr-card tbl">' +
      (rows.length ? '<div class="selbar" id="selbar"></div>' + rows.map(function (p) {
        return '<div class="row' + (S.sel[p.id] ? " sel" : "") + '" data-id="' + p.id + '"><input class="pk" type="checkbox" aria-label="Select ' + esc(p.couple_names) + '"' + (S.sel[p.id] ? " checked" : "") + '>' +
          '<a class="rl" href="#/project/' + p.id + '"><span class="d">' + esc(p.wedding_date ? C.fmtDate(p.wedding_date) : "No date") + '</span><span class="t">' + esc(p.couple_names) + "<small>" + esc([p.venue, p.location].filter(Boolean).join(", ") + (p.quote_custom ? " · custom quote" : p.quote_ref ? " · from the website" : "")) + "</small></span><span class=\"pl\">" + esc(p.planner_name || "") + "</span><span class=\"am\">" + (p.total ? eur(p.total) : "") + "</span>" + pill(p.status) + "</a></div>";
      }).join("") : '<p class="empty">No project matches. Create one with “New project”.</p>') + "</section>");
    $$(".tabs button").forEach(function (b) { b.onclick = function () { S.filter = b.getAttribute("data-f"); projects(); }; });
    $("#q").oninput = function (e) { S.q = e.target.value; var pos = e.target.selectionStart; projects(); var el = $("#q"); el.focus(); el.setSelectionRange(pos, pos); };

    /* ---- tick boxes + actions on the selection ---- */
    var selIds = function () { return Object.keys(S.sel); };
    function bar() {
      var el = $("#selbar"); if (!el) return;
      var n = selIds().length, inView = rows.filter(function (r) { return S.sel[r.id]; }).length;
      el.innerHTML = '<label class="auto"><input type="checkbox" id="selAll"> ' + (n ? "<strong>" + n + " selected</strong>" : "Select all") + "</label>" +
        (n ? '<select id="bulkStatus" aria-label="Change status"><option value="">Change status to…</option>' + Object.keys(ST).map(function (k) { return '<option value="' + k + '">' + ST[k].label + "</option>"; }).join("") + "</select>" +
             '<button class="btn danger sm" id="bulkDel" type="button">Delete ' + n + "…</button><button class=\"btn ghost sm\" id=\"bulkClear\" type=\"button\">Clear</button>" : "");
      var all = $("#selAll"); all.checked = rows.length > 0 && inView === rows.length; all.indeterminate = inView > 0 && inView < rows.length;
      all.onchange = function () { rows.forEach(function (r) { if (all.checked) S.sel[r.id] = true; else delete S.sel[r.id]; }); $$(".row[data-id]").forEach(function (row) { var on = !!S.sel[row.getAttribute("data-id")]; row.classList.toggle("sel", on); $(".pk", row).checked = on; }); bar(); };
      var st = $("#bulkStatus"), del = $("#bulkDel"), clr = $("#bulkClear");
      if (clr) clr.onclick = function () { S.sel = {}; projects(); };
      if (st) st.onchange = function () { if (st.value) bulkStatus(st.value); };
      if (del) del.onclick = bulkDelete;
    }
    $$(".row[data-id] .pk").forEach(function (cb) {
      cb.onchange = function () {
        var row = cb.closest(".row"), id = row.getAttribute("data-id");
        if (cb.checked) S.sel[id] = true; else delete S.sel[id];
        row.classList.toggle("sel", cb.checked); bar();
      };
    });
    function done(msg) { S.sel = {}; return reload().then(function () { toast(msg); projects(); }); }
    function bulkStatus(status) {
      var ids = selIds();
      if (!confirm("Set " + ids.length + " project" + (ids.length > 1 ? "s" : "") + " to “" + ST[status].label + "”?")) { projects(); return; }
      Promise.all(ids.map(function (id) {
        var p = byId(S.projects, id), row = { id: id, status: status };
        if (status === "quote" && p && !p.quote_sent_at) row.quote_sent_at = new Date().toISOString();
        return api.saveProject(row);
      })).then(function () { return done(ids.length + " project" + (ids.length > 1 ? "s" : "") + " updated"); }).catch(function (e) { fail(e); reload().then(projects); });
    }
    /* Deleting a project removes it from the calendar too (the calendar, the .ics file and your Google / Apple subscription are all built from the projects),
       together with its contracts, payments and automatic-email history. Contact cards are kept. */
    function bulkDelete() {
      var ids = selIds(), n = ids.length, names = ids.slice(0, 6).map(function (id) { return "• " + (byId(S.projects, id) || {}).couple_names; }).join("\n") + (n > 6 ? "\n• … and " + (n - 6) + " more" : "");
      var cs = S.contracts.filter(function (c) { return S.sel[c.project_id]; }), signed = cs.filter(function (c) { return c.status === "signed"; }).length;
      var paid = S.payments.filter(function (x) { return S.sel[x.project_id] && x.paid_at; }).length;
      var msg = "Delete " + n + " project" + (n > 1 ? "s" : "") + " for good?\n\n" + names + "\n\nThey disappear from the calendar too, with their " + cs.length + " contract" + (cs.length === 1 ? "" : "s") + " and their payments. This cannot be undone." +
        (signed ? "\n\nWARNING: " + signed + " SIGNED contract" + (signed > 1 ? "s" : "") + " will be deleted permanently" + (paid ? ", with " + paid + " payment" + (paid > 1 ? "s" : "") + " already received" : "") + "." : "");
      if (signed) { if (prompt(msg + "\n\nType DELETE to confirm.") !== "DELETE") return; }
      else if (!confirm(msg)) return;
      Promise.all(ids.map(function (id) { return api.deleteProject(id); })).then(function () { return done(n + " project" + (n > 1 ? "s" : "") + " deleted"); })
        .catch(function (e) { fail(e); S.sel = {}; reload().then(projects); });
    }
    bar();
  }

  /* ---------------- all contracts ---------------- */
  function contractsView() {
    shell("contracts", '<header class="top"><h1>Contracts</h1></header><section class="cr-card tbl">' + (S.contracts.length ? S.contracts.map(function (c) {
      var p = byId(S.projects, c.project_id) || {};
      return '<a class="row" href="#/project/' + c.project_id + '"><span class="d">' + esc(c.signed_at ? C.fmtDate(c.signed_at.slice(0, 10)) : C.fmtDate((c.created_at || "").slice(0, 10))) + '</span><span class="t">' + esc(p.couple_names || "") + "<small>" + esc(c.title) + "</small></span><span class=\"am\">" + (c.amount ? eur(c.amount) : "") + '</span><span class="pill ' + (c.status === "signed" ? "signed" : "quote") + '">' + CSTATUS[c.status] + "</span></a>";
    }).join("") : '<p class="empty">No contract yet. Open a project and create one.</p>') + "</section>");
  }

  /* ---------------- project form (new / edit) ---------------- */
  var F = [["couple_names", "Couple", "text", 1], ["couple_email", "Couple email", "email"], ["couple_phone", "Couple phone", "tel"], ["wedding_date", "Wedding date", "date"],
    ["venue", "Venue", "text"], ["location", "Location", "text"], ["collection", "Collection", "text"], ["total", "Quote total excl. travel (€)", "number"], ["travel_fees", "Travel / accommodation fees (€)", "number"]];
  var PL = [["planner_name", "Wedding planner", "text"], ["planner_company", "Company", "text"], ["planner_email", "Planner email", "email"], ["planner_phone", "Planner phone", "tel"]];
  /* "total" is stored all-in (travel included); the form shows it without travel and adds the travel fees on save. */
  function fieldValue(f, p) {
    if (f[0] === "total") return p.total == null ? "" : Math.round((+p.total - (+p.travel_fees || 0)) * 100) / 100;
    return p[f[0]] == null ? "" : p[f[0]];
  }
  var QE = function () { return window.CRMApp && window.CRMApp.quoteEditor; };   // js/crm-quote.js
  /* a custom quote (made in Tools) is edited in its own builder, not in the website-quote editor */
  function customCard(p) {
    return (window.CRMApp && window.CRMApp.selBox ? window.CRMApp.selBox(p) : "") + '<section class="cr-card" id="qe"><div class="sh"><h2>Custom quote</h2><span class="pill signed">Made in Tools</span></div><p class="hint">This quote was composed in <strong>Tools</strong> (its own packages, prices, descriptions and pictures). ' +
      'Open the builder to change anything: the client’s link updates by itself once you save.</p><div class="acts"><a class="btn" href="#/tools/quote/' + p.id + '">Edit in the quote builder</a>' +
      (p.proposal_url ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(p.proposal_url) + '">View the client’s page</a><a class="btn ghost" target="_blank" rel="noopener" title="Opens the page and starts the PDF (choose Save as PDF)" href="' + esc(p.proposal_url.replace("#", "?pdf=1#")) + '">PDF</a>' : "") + "</div></section>";
  }
  /* once the quote is built in the quote editor, its total and travel fees are managed there (they would otherwise drift apart) */
  function fld(f, p) {
    var managed = p.quote_lines && (f[0] === "total" || f[0] === "travel_fees");
    return '<label class="fld"><span>' + f[1] + '</span><input name="' + f[0] + '" type="' + f[2] + '" value="' + esc(fieldValue(f, p)) + '"' + (f[3] ? " required" : "") + (f[2] === "number" ? ' step="any" min="0"' : "") +
      (managed ? ' readonly title="Managed in the quote editor above"' : "") + "></label>";
  }

  function readForm(form) {
    var o = {};
    F.concat(PL).forEach(function (f) { var v = form.elements[f[0]].value.trim(); o[f[0]] = f[2] === "number" ? (v === "" ? null : +v) : (v === "" ? null : v); });
    if (o.total != null || o.travel_fees != null) o.total = Math.round(((+o.total || 0) + (+o.travel_fees || 0)) * 100) / 100;   // stored all-in
    o.status = form.elements.status.value; o.notes = form.elements.notes.value.trim() || null; o.proposal_url = form.elements.proposal_url.value.trim() || null;
    o.planner_id = form.elements.planner_id.value || null; o.auto_emails = form.elements.auto_emails.checked; o.bank_account = form.elements.bank_account.value || "EUR";
    return o;
  }
  function fromProposal(url) {
    var h = (url.indexOf("#") > -1 ? url.slice(url.indexOf("#")) : url), r = CQ.parseProposal(h);
    if (!r) return null;
    var a = r.answers, col = CQ.by(CQ.COLLECTIONS, a.wedding);
    return { couple_names: a.names, couple_email: a.email, wedding_date: /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : null, venue: a.venue, location: a.place, collection: col ? col.name : "", total: CQ.total(a), proposal_url: url };
  }

  /* checklist (same data as the Tracker page): projects.tracker = { "Item": { s: todo|pending|done, n: note } } */
  var TS = { todo: "To do", pending: "In progress", done: "Done" };
  function checklistItems() { return (S.settings.checklist || T.DEFAULT_CHECKLIST).split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }
  function cellOf(p, item) { return (p.tracker && p.tracker[item]) || { s: "todo", n: "" }; }
  function cycle(p, item) {
    var order = ["todo", "pending", "done"], c = cellOf(p, item), t = Object.assign({}, p.tracker || {});
    t[item] = { s: order[(order.indexOf(c.s) + 1) % 3], n: c.n || "" };
    return api.saveProject({ id: p.id, tracker: t }).then(reload);
  }
  function checklistPanel(p) {
    return '<section class="cr-card"><h2>Checklist</h2>' + checklistItems().map(function (it, i) {
      var c = cellOf(p, it);
      return '<div class="crow" data-ci="' + i + '"><div class="ct"><strong>' + esc(it) + '</strong></div><div class="ca"><input class="cnote" placeholder="Note" value="' + esc(c.n || "") + '"><select class="cstate">' +
        Object.keys(TS).map(function (k) { return '<option value="' + k + '"' + (c.s === k ? " selected" : "") + ">" + TS[k] + "</option>"; }).join("") + "</select></div></div>";
    }).join("") + "</section>";
  }
  function wireChecklist(p) {
    var items = checklistItems();
    $$("[data-ci]").forEach(function (row) {
      var it = items[+row.getAttribute("data-ci")];
      var save = function () {
        var t = Object.assign({}, p.tracker || {}); t[it] = { s: $(".cstate", row).value, n: $(".cnote", row).value.trim() };
        api.saveProject({ id: p.id, tracker: t }).then(reload).then(function () { p = byId(S.projects, p.id) || p; }).catch(fail);
      };
      $(".cstate", row).onchange = save; $(".cnote", row).onchange = save;
    });
  }

  function projectForm(p) {
    var isNew = !p.id;
    var planners = S.contacts.filter(function (c) { return c.kind === "planner"; });
    shell("projects", '<header class="top"><h1>' + (isNew ? "New project" : esc(p.couple_names)) + '</h1>' + (isNew ? "" : pill(p.status)) + "</header>" +
      (isNew ? '<section class="cr-card"><h2>Start from a quotation</h2><p class="hint">Paste the “See my proposal” link of a couple: their names, date, venue and total are filled in for you.</p><div class="inl"><input id="imp" type="url" placeholder="https://www.chromatafilms.com/proposal.html#…"><button class="btn ghost" id="impGo" type="button">Fill from link</button></div></section>' : "") +
      (p.quote_ref ? validationPanel(p) : "") +
      (isNew ? "" : p.quote_custom ? customCard(p) : (window.CRMApp && window.CRMApp.selBox ? window.CRMApp.selBox(p) : "") + (!QE() ? "" : QE().html(p))) +
      '<form id="pf" class="cr-card"><h2>Wedding</h2><div class="grid2">' + F.map(function (f) { return fld(f, p); }).join("") + '<label class="fld"><span>Status</span><select name="status">' +
      Object.keys(ST).map(function (k) { return '<option value="' + k + '"' + ((p.status || "lead") === k ? " selected" : "") + ">" + ST[k].label + "</option>"; }).join("") + "</select></label>" +
      '<label class="fld"><span>Bank account to give the couple</span><select name="bank_account">' + ["EUR", "CHF", "USD"].map(function (a) { return '<option value="' + a + '"' + ((p.bank_account || "EUR") === a ? " selected" : "") + ">" + a + " account" + (C.bankFor(S.settings, a) ? "" : " (not filled in Settings)") + "</option>"; }).join("") + "</select></label></div>" +
      '<p class="hint" id="totAll" style="margin-top:10px"></p>' +
      '<h2>Wedding planner</h2><div class="grid2"><label class="fld" style="grid-column:1/-1"><span>Pick from your contacts</span><select name="planner_id"><option value="">None / not in my contacts</option>' +
      planners.map(function (c) { return '<option value="' + c.id + '"' + (p.planner_id === c.id ? " selected" : "") + ">" + esc(c.name + (c.company ? " · " + c.company : "")) + "</option>"; }).join("") + "</select></label>" + PL.map(function (f) { return fld(f, p); }).join("") + "</div>" +
      '<h2>Notes</h2><label class="fld"><textarea name="notes" rows="4" placeholder="Anything useful: dress code, timeline, contacts on the day…">' + esc(p.notes || "") + '</textarea></label>' +
      '<label class="auto" style="margin-top:14px"><input type="checkbox" name="auto_emails"' + (p.auto_emails === false ? "" : " checked") + '> Send the automatic emails to this couple (quote follow-up and countdown)</label>' +
      '<input type="hidden" name="proposal_url" value="' + esc(p.proposal_url || "") + '">' +
      '<div class="acts"><button class="btn" type="submit">' + (isNew ? "Create project" : "Save") + "</button>" + (isNew ? "" : '<button class="btn danger" id="del" type="button">Delete project</button>') +
      (p.proposal_url ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(p.proposal_url) + '">View proposal</a>' : "") +
      (isNew ? "" : '<a class="btn ghost" href="' + esc(selfMail(p)) + '">Email me this quote</a>') + "</div></form>" +
      (isNew ? "" : contractsPanel(p) + paymentsPanel(p) + checklistPanel(p) + '<section class="cr-card soon"><h2>Film delivery</h2><p class="hint">Coming in version 2: add the private streaming link and the download links for each film, and share one page with the couple after the wedding.</p></section>'));
    var pf = $("#pf");
    var showAll = function () {
      var b = pf.elements.total.value, t = pf.elements.travel_fees.value, el = $("#totAll"); if (!el) return;
      el.innerHTML = b === "" && t === "" ? "" : "Total including travel and accommodation: <strong>" + eur((+b || 0) + (+t || 0)) + "</strong>" + (t === "" ? " (travel and accommodation still to be confirmed with the couple)" : " (shown to the couple as the final amount, “all travel and accommodation fees included”)");
    };
    pf.elements.total.addEventListener("input", showAll); pf.elements.travel_fees.addEventListener("input", showAll); showAll();
    if (isNew) $("#impGo").onclick = function () {
      var d = fromProposal($("#imp").value.trim());
      if (!d) { toast("That link is not a valid proposal link", true); return; }
      Object.keys(d).forEach(function (k) { var el = pf.elements[k]; if (el && d[k] != null) el.value = d[k]; });
      toast("Filled in from the proposal");
    };
    pf.elements.planner_id.addEventListener("change", function () {
      var c = byId(S.contacts, pf.elements.planner_id.value); if (!c) return;
      pf.elements.planner_name.value = c.name || ""; pf.elements.planner_company.value = c.company || ""; pf.elements.planner_email.value = c.email || ""; pf.elements.planner_phone.value = c.phone || "";
    });
    pf.addEventListener("submit", function (e) {
      e.preventDefault();
      var row = readForm(pf); if (!row.couple_names) return;
      if (p.id) row.id = p.id;
      if (row.status === "quote" && !p.quote_sent_at) row.quote_sent_at = new Date().toISOString();
      if (row.wedding_date && row.status !== "declined") {
        var clash = S.projects.filter(function (x) { return x.id !== p.id && x.wedding_date === row.wedding_date && isSigned(x.status); })[0];
        if (clash && !confirm("A signed project already exists on this date (" + clash.couple_names + "). Save anyway?")) return;
      }
      api.saveProject(row).then(function (saved) { return reload().then(function () { toast("Saved"); location.hash = "#/project/" + saved.id; if (p.id) render(); }); }).catch(fail);
    });
    var del = $("#del"); if (del) del.onclick = function () {
      if (confirm("Delete this project and its contracts? This cannot be undone.")) api.deleteProject(p.id).then(reload).then(function () { location.hash = "#/projects"; }).catch(fail);
    };
    if (!isNew) { wireContracts(p); wirePayments(p); wireChecklist(p); if (QE() && !p.quote_custom) QE().wire(p); }
    wireValidation(p);
  }

  /* ---------------- website quote: the studio validates before the couple can sign ---------------- */
  function selfMail(p) {
    var me = (S.user && S.user.email && S.user.email.indexOf("@") > 0 && S.user.email.indexOf("demo") !== 0) ? S.user.email : "contact@chromatafilms.com";
    var L = ["Quote for " + (p.couple_names || ""), "", "Status: " + (ST[p.status] || ST.lead).label, "Wedding date: " + (p.wedding_date ? C.fmtDate(p.wedding_date) : "not set"),
      "Venue: " + [p.venue, p.location].filter(Boolean).join(", "), "Collection: " + (p.collection || ""), "Total: " + (p.total ? C.money(p.total) : "not set") + (p.travel_fees != null ? " (travel and accommodation included: " + C.money(p.travel_fees) + ")" : " (travel and accommodation still to be confirmed)"),
      "Couple email: " + (p.couple_email || ""), "Couple phone: " + (p.couple_phone || ""),
      p.planner_name ? "Wedding planner: " + [p.planner_name, p.planner_company, p.planner_email, p.planner_phone].filter(Boolean).join(" · ") : "",
      p.proposal_url ? "Proposal: " + p.proposal_url : "", p.notes ? "\nNotes:\n" + p.notes : "", "", "Back office: " + location.origin + location.pathname + "#/project/" + p.id].filter(function (x) { return x !== ""; });
    return "mailto:" + encodeURIComponent(me) + "?subject=" + encodeURIComponent("Quote · " + (p.couple_names || "") + (p.wedding_date ? " · " + C.fmtDate(p.wedding_date) : "")) + "&body=" + encodeURIComponent(L.join("\n"));
  }
  function proposalMail(p) {
    var b = "Hello " + (p.couple_names || "") + ",\n\nThank you for your request. Your personal proposal is ready:\n" + (p.proposal_url || "") + "\n\nIf you are happy with it, you can accept it there and sign the agreement online, in about two minutes. We will confirm your date as soon as the first payment is received. Do not hesitate to write back if you would like to adjust anything.\n\nWarmly,\nChromata Films";
    return "mailto:" + encodeURIComponent(p.couple_email || "") + "?subject=" + encodeURIComponent("Your Chromata Films proposal") + "&body=" + encodeURIComponent(b);
  }
  function validationPanel(p) {
    var v = p.quote_validated_at, ref = esc(p.quote_ref.slice(0, 6).toUpperCase());
    return '<section class="cr-card" id="qv"><div class="sh"><h2>Website quote · ' + (v ? "validated" : "to validate") + '</h2><span class="pill ' + (v ? "signed" : "quote") + '">' + (v ? "Validated" : "Not validated") + "</span></div>" +
      '<p class="hint">' + (p.quote_custom ? "Custom quote made in Tools" : "Created automatically from the website quotation") + " (ref <strong>" + ref + "</strong>)." + (p.contact_id && byId(S.contacts, p.contact_id) ? ' <a href="#/contacts/' + p.contact_id + '">Open the contact card</a>.' : "") + "</p>" +
      (QE() ? QE().opensBlock(p) : "") +
      (v ? '<p class="hint"><strong>Validated on ' + esc(C.fmtDate(v.slice(0, 10))) + ".</strong> The signing button now shows on their proposal page. Email them the proposal, or create and send the contract yourself below.</p>"
         : '<p class="hint"><strong>The couple cannot sign yet.</strong> Check the quote in the editor below (add travel or accommodation, the planner commission, then save), pick the bank account, and validate. Only then does the signing button appear on their proposal page.</p>') +
      (QE() ? QE().validityLine(p) : "") +
      (p.quote_verified === false ? '<p class="hint" style="color:var(--bad)">The database could not re-check the total of this quote yet (open the back office once after updating it), so online signing stays closed for it.</p>' : "") +
      '<div class="acts">' + (v ? '<a class="btn" href="' + esc(proposalMail(p)) + '">Email the proposal to the couple</a><button class="btn ghost" id="qWithdraw" type="button">Withdraw validation</button>' : '<button class="btn" id="qValidate" type="button">Validate the quote</button>') +
      (p.proposal_url ? '<button class="btn ghost" id="qCopy" type="button">Copy proposal link</button>' : "") + "</div></section>";
  }
  function wireValidation(p) {
    var go = $("#qValidate"), wd = $("#qWithdraw"), cp = $("#qCopy");
    if (go) go.onclick = function () {
      var acct = p.bank_account || "EUR", msg = "Validate this quote at " + (p.total ? C.money(p.total) : "an unset total") + (p.travel_fees == null ? ", travel and accommodation NOT filled in yet" : ", travel and accommodation included") + " (bank account: " + acct + ")? The couple will then be able to sign online.";
      if (!C.bankFor(S.settings, acct)) msg += "\n\nWarning: the " + acct + " bank details are empty in Settings, so they still cannot sign until you add them.";
      if (!confirm(msg)) return;
      api.saveProject({ id: p.id, quote_validated_at: new Date().toISOString() }).then(reload).then(function () { toast("Quote validated"); render(); }).catch(fail);
    };
    if (wd) wd.onclick = function () { if (confirm("Withdraw the validation? The signing button disappears from their proposal page.")) api.saveProject({ id: p.id, quote_validated_at: null }).then(reload).then(function () { toast("Validation withdrawn"); render(); }).catch(fail); };
    if (cp) cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(p.proposal_url) : Promise.reject()).then(function () { toast("Proposal link copied"); }, function () { prompt("Copy this link:", p.proposal_url); }); };
  }

  /* ---------------- contracts inside a project ---------------- */
  function contractsPanel(p) {
    var list = S.contracts.filter(function (c) { return c.project_id === p.id; });
    var ed = S.editingContract && byId(list, S.editingContract);
    if (ed && ed.status === "signed") ed = null;   // signed meanwhile: a signed contract can never be edited
    var rows = list.map(function (c) {
      var link = signLink(c);
      // a tick box on drafts and sent contracts (e.g. the client changed their mind); a signed contract is a legal record and is kept
      var pick = c.status === "signed" ? '<span class="cpk cpk-off" title="A signed contract cannot be deleted"></span>'
        : '<input class="cpk" type="checkbox" aria-label="Select ' + esc(c.title) + '"' + (S.csel && S.csel[c.id] ? " checked" : "") + ">";
      return '<div class="crow" data-id="' + c.id + '"><label class="cpick">' + pick + '<div class="ct"><strong>' + esc(c.title) + "</strong><small>" + CSTATUS[c.status] + " · Payment " + esc(C.planLabel(c)) + (c.signed_at ? " · " + esc(C.fmtDate(c.signed_at.slice(0, 10))) + " by " + esc(c.signed_name) : "") + "</small></div></label><div class=\"ca\">" +
        (c.status === "draft" ? '<button class="btn ghost sm" data-a="edit">Edit</button><button class="btn sm" data-a="send">Send for signature</button>' : "") +
        (c.status === "sent" ? '<button class="btn ghost sm" data-a="edit">Edit</button><button class="btn ghost sm" data-a="copy" data-l="' + esc(link) + '">Copy link</button><a class="btn ghost sm" href="' + esc(mailto(p, c, link)) + '">Email it</a><a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(link) + '">Open as client</a>' : "") +
        (c.status !== "signed" ? '<button class="btn danger sm" data-a="del">Delete</button>' : "") +
        (c.status === "signed" ? '<button class="btn ghost sm" data-a="view">View signed copy</button>' : "") + "</div></div>";
    }).join("");
    var pct1 = ed ? C.pctOf(ed.pay_plan, ed.pay_pct) : 50;
    var editor = ed ? '<div class="editor">' +
      (ed.status === "sent" ? '<p class="hint"><strong>This contract has already been sent.</strong> When you save, the client sees the new version on the same signing link (nothing to resend). If they have the page open, they are asked to read the new version before they can sign. Let them know it has changed.</p>' : "") +
      '<label class="fld"><span>Title</span><input id="cTitle" value="' + esc(ed.title) + '"></label><label class="fld"><span>Amount (€)</span><input id="cAmt" type="number" step="any" value="' + esc(ed.amount || "") + '"></label>' +
      '<div class="fld"><span>Payment schedule <small>(created automatically when the client signs)</small></span><div class="acts" style="margin:0;align-items:center"><label>At signature <input id="cPct1" type="number" min="0" max="100" step="any" style="width:5.5em" value="' + pct1 + '"> %</label><label>Final payment, 6 weeks before the event <input id="cPct2" type="number" min="0" max="100" step="any" style="width:5.5em" value="' + (Math.round((100 - pct1) * 100) / 100) + '"> %</label><button class="btn ghost sm" type="button" data-pp="50">50 / 50</button><button class="btn ghost sm" type="button" data-pp="100">100 / 0</button></div><small class="hint">Type any percentages you like: the other one adjusts so they always add up to 100%.</small></div>' +
      '<div class="fld"><span>Your own contract</span><div class="acts" style="margin:0"><button class="btn ghost" id="cImport" type="button">Import a file (.docx, .md, .txt)</button><input id="cFile" type="file" accept=".docx,.md,.markdown,.txt" hidden></div><small class="hint">The file replaces the text below. Word headings become headings, bold stays bold, lists become bullets. You can write {{client}}, {{total}}, {{deposit}}, {{balance}}, {{date}} or {{bank_details}} in it: they are filled in when you save. Check that the payment clause says the same as the schedule above.</small></div>' +
      '<label class="fld"><span>Contract text <small>(lines starting with ## are headings, **bold**, "- " bullets)</small></span><textarea id="cBody" rows="18">' + esc(ed.body) + '</textarea></label><div class="acts"><button class="btn" id="cSave" type="button">Save contract</button><button class="btn ghost" id="cCancel" type="button">Close</button></div></div>' : "";
    var nSel = list.filter(function (c) { return S.csel && S.csel[c.id] && c.status !== "signed"; }).length;
    return '<section class="cr-card" id="cs"><div class="sh"><h2>Contracts</h2><div class="acts" style="margin:0">' +
      (list.some(function (c) { return c.status !== "signed"; }) ? '<button class="btn danger" id="cDelSel" type="button"' + (nSel ? "" : " disabled") + ">Delete selected" + (nSel ? " (" + nSel + ")" : "") + "</button>" : "") + '<button class="btn ghost" id="cNewFile" type="button">Create from my file</button><button class="btn" id="cNew" type="button">Create contract</button><input id="cNewInput" type="file" accept=".docx,.md,.markdown,.txt" hidden></div></div>' + (rows || '<p class="empty">No contract for this project yet. "Create contract" starts from the studio template (Settings); "Create from my file" starts from your own .docx or .md file.</p>') + editor + '<div id="signed"></div></section>';
  }
  function mailto(p, c, link) {
    var s = "Your Chromata Films agreement to sign", b = "Hello " + (p.couple_names || "") + ",\n\nHere is your wedding film agreement. You can read it and sign it online, from your phone or computer:\n" + link + "\n\nWe will confirm your date as soon as it is signed.\n\nWarmly,\nChromata Films";
    return "mailto:" + encodeURIComponent(p.couple_email || "") + "?subject=" + encodeURIComponent(s) + "&body=" + encodeURIComponent(b);
  }
  function wireContracts(p) {
    $("#cNew").onclick = function () {
      var t = C.build(p, p.total, S.settings);
      api.saveContract({ project_id: p.id, title: t.title, body: t.body, amount: p.total || null }).then(function (c) { S.editingContract = c.id; return reload(); }).then(render).catch(fail);
    };
    /* the studio's own contract (Word or Markdown): a draft is made from the file; {{tokens}} are filled in on save / send */
    $("#cNewFile").onclick = function () { $("#cNewInput").click(); };
    $("#cNewInput").onchange = function () {
      var f = this.files[0]; this.value = "";
      if (f) C.importFile(f).then(function (text) {
        if (!text.trim()) throw new Error("This file seems empty.");
        return api.saveContract({ project_id: p.id, title: C.titleFor(p), body: text, amount: p.total || null });
      }).then(function (c) { S.editingContract = c.id; return reload(); }).then(function () { render(); toast("Contract imported: check the text and the payment schedule, then save"); var e = $("#cs .editor"); if (e) e.scrollIntoView({ behavior: "smooth" }); }).catch(fail);
    };
    $$("#cs .cpk[type=checkbox]").forEach(function (box) {
      box.onchange = function () {
        var id = box.closest(".crow").getAttribute("data-id");
        S.csel = S.csel || {};
        if (box.checked) S.csel[id] = 1; else delete S.csel[id];
        var n = $$("#cs .cpk[type=checkbox]:checked").length, d = $("#cDelSel");
        if (d) { d.disabled = !n; d.textContent = "Delete selected" + (n ? " (" + n + ")" : ""); }
      };
    });
    var delSel = $("#cDelSel");
    if (delSel) delSel.onclick = function () {
      var ids = $$("#cs .cpk[type=checkbox]:checked").map(function (b) { return b.closest(".crow").getAttribute("data-id"); });
      if (ids.length) deleteContracts(p, ids);
    };
    $$(".crow [data-a]").forEach(function (b) {
      b.onclick = function () {
        var id = b.closest(".crow").getAttribute("data-id"), c = byId(S.contracts, id), a = b.getAttribute("data-a");
        if (a === "edit") { S.editingContract = id; render(); }
        else if (a === "del") deleteContracts(p, [id]);
        else if (a === "send") {
          var warn = (!S.settings.studio_signature ? "\n\nNote: the studio signature is not set yet (Settings)." : "");
          var f1 = C.pctOf(c.pay_plan, c.pay_pct), full = f1 >= 100, body = /\{\{\w+\}\}/.test(c.body) ? C.fillText(c.body, p, c.amount, S.settings, c.pay_plan, c.pay_pct) : c.body;
          if (/\[Bank details/.test(body) && !confirm("The contract still contains the placeholder for bank details (Settings). Send anyway?")) return;
          if (full && /\b50 ?%/.test(body) && !confirm("The payment schedule is 100% on signature, but the text still mentions 50%. Send anyway?")) return;
          if (!full && f1 === 50 && /\b100 ?%/.test(body) && !confirm("The payment schedule is 50% / 50%, but the text mentions 100%. Send anyway?")) return;
          if (confirm("Once sent, the text can no longer be changed. Payment: " + C.planLabel(c) + ". Send it for signature?" + warn)) {
            var upd = { id: id, status: "sent", sent_at: new Date().toISOString(), studio_signature: S.settings.studio_signature || null };
            if (body !== c.body) upd.body = body;
            api.saveContract(upd)
              .then(function () { return (p.status === "lead" || p.status === "quote") ? api.saveProject({ id: p.id, status: "signature" }) : null; })
              .then(reload).then(function () { toast("Ready: copy the link or email it"); render(); }).catch(fail);
          }
        }
        else if (a === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(b.getAttribute("data-l")) : Promise.reject()).then(function () { toast("Signing link copied"); }, function () { prompt("Copy this link:", b.getAttribute("data-l")); }); }
        else if (a === "view") { showSigned(c); }
      };
    });
    var save = $("#cSave");
    if (save) {
      save.onclick = function () {
        var amt = $("#cAmt").value === "" ? null : +$("#cAmt").value, pct = Math.min(100, Math.max(0, +$("#cPct1").value || 0)), plan = pct >= 100 ? "full" : "split", cur = byId(S.contracts, S.editingContract) || {};
        if (cur.status === "sent") {
          var body = C.fillText($("#cBody").value, p, amt, S.settings, plan, pct);
          if (plan === "full" && /\b50 ?%/.test(body) && !confirm("The payment schedule is 100% on signature, but the text still mentions 50%. Save anyway?")) return;
          if (plan !== "full" && pct === 50 && /\b100 ?%/.test(body) && !confirm("The payment schedule is 50% / 50%, but the text mentions 100%. Save anyway?")) return;
          if (!confirm("This contract has already been sent. Save your changes? The client will see the new version on the same signing link.")) return;
        }
        api.saveContract({ id: S.editingContract, title: $("#cTitle").value.trim(), body: C.fillText($("#cBody").value, p, amt, S.settings, plan, pct), amount: amt, pay_plan: plan, pay_pct: pct }).then(reload).then(function () { toast("Contract saved"); render(); }).catch(fail);
      };
      var q1 = $("#cPct1"), q2 = $("#cPct2");
      function clampP(v) { v = +v; return isFinite(v) ? Math.min(100, Math.max(0, v)) : 0; }
      q1.oninput = function () { q2.value = Math.round((100 - clampP(q1.value)) * 100) / 100; };
      q2.oninput = function () { q1.value = Math.round((100 - clampP(q2.value)) * 100) / 100; };
      $$("[data-pp]").forEach(function (b) { b.onclick = function () { q1.value = b.getAttribute("data-pp"); q1.oninput(); }; });
      $("#cImport").onclick = function () { $("#cFile").click(); };
      $("#cFile").onchange = function () {
        var f = this.files[0]; this.value = "";
        if (f) C.importFile(f).then(function (text) {
          if (!text.trim()) throw new Error("This file seems empty.");
          if ($("#cBody").value.trim() && !confirm("Replace the current contract text with " + f.name + "?")) return;
          $("#cBody").value = text; toast("Imported. Check it, then Save contract");
        }).catch(fail);
      };
      $("#cCancel").onclick = function () { S.editingContract = null; render(); };
    }
  }
  /* Deletes drafts and sent contracts (never a signed one). A sent contract's signing link stops working at once.
     When no contract is left waiting for a signature, the project goes back from "Awaiting signature" to "Quote sent". */
  function deleteContracts(p, ids) {
    var cs = ids.map(function (id) { return byId(S.contracts, id); }).filter(function (c) { return c && c.status !== "signed"; });
    if (!cs.length) return;
    var sent = cs.filter(function (c) { return c.status === "sent"; }).length;
    var msg = "Delete " + (cs.length > 1 ? "these " + cs.length + " contracts" : "this contract") + " for good?\n\n" + cs.map(function (c) { return "· " + c.title + " (" + CSTATUS[c.status] + ")"; }).join("\n") +
      (sent ? "\n\nThe client's signing link" + (sent > 1 ? "s stop" : " stops") + " working immediately. If you send a new contract, email them its new link." : "") + "\n\nThis cannot be undone.";
    if (!confirm(msg)) return;
    var gone = {};
    cs.forEach(function (c) { gone[c.id] = 1; if (S.csel) delete S.csel[c.id]; });
    if (gone[S.editingContract]) S.editingContract = null;
    var still = S.contracts.some(function (c) { return c.project_id === p.id && !gone[c.id] && c.status === "sent"; });
    cs.reduce(function (pr, c) { return pr.then(function () { return api.deleteContract(c.id); }); }, Promise.resolve())
      .then(function () { return (!still && p.status === "signature") ? api.saveProject({ id: p.id, status: "quote" }) : null; })
      .then(reload).then(function () { toast(cs.length > 1 ? cs.length + " contracts deleted" : "Contract deleted"); render(); })
      .catch(function (e) { reload().then(render); fail(e); });
  }
  function showSigned(c) {
    $("#signed").innerHTML = '<div class="signed-copy"><div class="sg-title">' + esc(c.title) + "</div>" + C.render(c.signed_body || c.body) +
      '<div class="sigbox">' + (c.studio_signature ? '<div><small>For Chromata Films SARL</small><img alt="Studio signature" src="' + esc(c.studio_signature) + '"></div>' : "") + '<div><small>THE CLIENT</small><img alt="Signature" src="' + esc(c.signature) + '"></div><div><strong>' + esc(c.signed_name) + "</strong><small>Signed " + esc(new Date(c.signed_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })) + "</small><small>Fingerprint (SHA-256): " + esc(c.body_sha256 || "") + '</small></div></div><div class="acts"><button class="btn ghost" onclick="window.print()">Print / save as PDF</button></div></div>';
    $("#signed").scrollIntoView({ behavior: "smooth" });
  }

  /* ---------------- payments ---------------- */
  function payState(x) { return x.paid_at ? "paid" : (x.due_date < iso(new Date()) ? "overdue" : "due"); }
  function paymentsPanel(p) {
    var list = S.payments.filter(function (x) { return x.project_id === p.id; }).sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; });
    if (!list.length) return '<section class="cr-card"><h2>Payments</h2><p class="hint">The payment schedule chosen in the contract (50% on signature and 50% six weeks before the event, or 100% on signature) appears here as soon as the contract is signed.</p></section>';
    return '<section class="cr-card"><h2>Payments</h2>' + list.map(function (x) {
      var st = payState(x), cls = st === "paid" ? "signed" : (st === "overdue" ? "declined" : "quote");
      return '<div class="crow" data-pid="' + x.id + '"><div class="ct"><strong>' + esc(x.label) + "</strong><small>" + eur(x.amount) + " · due " + esc(C.fmtDate(x.due_date)) + (x.paid_at ? " · paid " + esc(C.fmtDate(x.paid_at.slice(0, 10))) : "") +
        (x.reminders_count ? " · " + x.reminders_count + " reminder" + (x.reminders_count > 1 ? "s" : "") + " sent" : "") + '</small></div><div class="ca"><span class="pill ' + cls + '">' + (st === "paid" ? "Paid" : (st === "overdue" ? "Overdue" : "Upcoming")) + "</span>" +
        (x.paid_at ? '<button class="btn ghost sm" data-p="unpay">Undo</button>' : '<button class="btn sm" data-p="pay">Mark as paid</button><a class="btn ghost sm" href="' + esc(reminderMail(p, x)) + '">Remind by email</a><label class="auto"><input type="checkbox" data-p="auto"' + (x.remind ? " checked" : "") + "> auto reminders</label>") + "</div></div>";
    }).join("") + '<p class="hint" style="margin-top:12px">Automatic reminders go to the client by email when a payment is late (see docs/crm/SETUP.md, step 5).</p></section>';
  }
  function reminderMail(p, x) {
    var c = byId(S.contracts, x.contract_id) || {}, to = c.client_email || p.couple_email || "";
    // the clause numbers and the late-payment interest belong to the studio template; a contract imported from a file may not have them
    var tpl = /5% per annum/.test(c.signed_body || c.body || "");
    var b = "Hello " + (c.client_names || p.couple_names || "") + ",\n\nA friendly reminder: the payment below is now due for your " + (p.quote_custom ? "film" : "wedding film") + ".\n\n" + x.label + "\nAmount: " + C.money(x.amount) + "\nDue date: " + C.fmtDate(x.due_date) + "\n\nBank details:\n" + (C.bankFor(S.settings, p.bank_account) || (tpl ? "[see clause 13 of your agreement]" : "[see the payment clause of your agreement]")) + "\n\n" + (tpl ? "Please note that, as per clause 11 of the agreement, interest of 5% per annum applies to late payments. " : "") + "If you have already paid, thank you and please ignore this message.\n\nWarmly,\nChromata Films";
    return "mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent("Payment reminder · " + (p.couple_names || "")) + "&body=" + encodeURIComponent(b);
  }
  function wirePayments(p) {
    $$("[data-pid] [data-p]").forEach(function (el) {
      var id = el.closest("[data-pid]").getAttribute("data-pid"), a = el.getAttribute("data-p");
      el[a === "auto" ? "onchange" : "onclick"] = function () {
        var f = a === "pay" ? { paid_at: new Date().toISOString() } : a === "unpay" ? { paid_at: null } : { remind: el.checked };
        var next = api.savePayment(id, f);
        // the first payment received turns "awaiting payment" into "booked"
        if (a === "pay" && p.status === "payment") next = next.then(function () { return api.saveProject({ id: p.id, status: "booked" }); });
        next.then(reload).then(function () { toast("Updated"); render(); }).catch(fail);
      };
    });
  }

  /* ---------------- router ---------------- */
  var views = { dashboard: dashboard, calendar: calendar, projects: projects, contracts: contractsView };
  function render() {
    var parts = location.hash.replace(/^#\/?/, "").split("/");
    if (parts[0] === "project" && parts[1]) {
      var p = byId(S.projects, parts[1]);
      if (p) { projectForm(p); return; }
      location.hash = "#/projects"; return;
    }
    if (parts[0] === "new") { projectForm({ status: "lead" }); return; }
    (views[parts[0]] || dashboard)(parts[1], parts[2]);
    window.scrollTo(0, 0);
  }

  /* The database re-computes every website quote and builds contracts itself, so it needs a copy of the price list
     (js/quote-core.js) and of the default contract text. Refreshed here each time the studio opens the back office. */
  function syncQuoteSettings() {
    if (api.kind !== "supabase" || !window.CQ || !CQ.priceTable) return;
    var want = { quote_prices: JSON.stringify(CQ.priceTable()), contract_template_default: C.DEFAULT_TEMPLATE }, diff = {};
    Object.keys(want).forEach(function (k) { if (S.settings[k] !== want[k]) diff[k] = want[k]; });
    if (!Object.keys(diff).length) return;
    api.saveSettings(diff).then(function () { Object.assign(S.settings, diff); }).catch(function () {});
  }

  function boot() {
    api.session().then(function (u) {
      S.user = u;
      /* the studio's own browser is never asked for an email on a proposal link (and never alerts the studio about itself) */
      try { if (u) localStorage.setItem("cq-studio", "1"); else localStorage.removeItem("cq-studio"); } catch (e) {}
      if (!u) { loginView(); return; }
      var m = api.mfa && api.mfa.status ? api.mfa.status() : Promise.resolve({ enrolled: false, needsChallenge: false, factors: [] });
      return m.then(function (st) {
        S.mfa = st;
        if (st.needsChallenge) { mfaView(); return; }
        return reload().then(function () { render(); syncQuoteSettings(); });
      });
    }).catch(function (e) { app.innerHTML = '<div class="cr-login"><div class="cr-card"><h1>Connection problem</h1><p class="err">' + esc(e.message) + "</p></div></div>"; });
  }
  window.addEventListener("hashchange", function () { if (S.user && !(S.mfa && S.mfa.needsChallenge)) { S.editingContract = null; render(); } });

  window.CRMApp = { S: S, api: api, C: C, T: T, D: D, esc: esc, eur: eur, $: $, $$: $$, iso: iso, byId: byId, toast: toast, fail: fail, pill: pill, ST: ST, isSigned: isSigned, shell: shell, reload: reload, render: render, boot: boot,
    views: views, customCard: customCard, checklistItems: checklistItems, syncQuoteSettings: syncQuoteSettings, cellOf: cellOf, cycle: cycle, TS: TS, FOLLOWUP_DAYS: FOLLOWUP_DAYS };
})();
