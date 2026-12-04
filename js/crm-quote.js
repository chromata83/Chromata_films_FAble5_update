/* Chromata CRM — the quote editor (inside a project). Loaded after crm.js and BEFORE crm-views.js (which starts the app).

   The studio changes what is in a quote here: collection, team, options, travel / accommodation, the wedding planner's
   commission and the issue date. "Save" writes the studio's version into the project (quote_sel, quote_lines, total...),
   and the couple's proposal page asks the database for it each time it opens, so the SAME link shows the new quote by itself.

   The planner commission is private: it is spread inside the prices the couple sees (CQ.studioQuote), there is never a
   separate commission line, and the public database function never returns it. */
(function () {
  "use strict";
  var A = window.CRMApp, S = A.S, api = A.api, C = A.C, esc = A.esc, eur = A.eur, $ = A.$, $$ = A.$$, toast = A.toast, fail = A.fail, byId = A.byId, iso = A.iso;
  var Q = window.CQ;

  var dayOf = function (ts) { return ts ? String(ts).slice(0, 10) : ""; };
  /* The day the quote was issued: the editor's own date, else the day the website sent it. */
  function issuedISO(p) { return dayOf(p.quote_issued_at || p.quote_sent_at || p.created_at) || iso(new Date()); }
  function untilISO(p) { return Q.validUntil(issuedISO(p)); }
  function expired(p) { return untilISO(p) < iso(new Date()); }

  /* the choices currently in the quote: the studio's saved ones, else what the couple's link holds, else nothing yet */
  function startAnswers(p) {
    if (p.quote_sel) return Q.fromSel(p.quote_sel);
    if (p.proposal_url && p.proposal_url.indexOf("#") > -1) { var r = Q.parseProposal(p.proposal_url.slice(p.proposal_url.indexOf("#"))); if (r) return r.answers; }
    return Q.blank();
  }
  /* planner commission, shown back as an amount in euros */
  function startCommission(p) { return p.quote_commission == null ? "" : String(p.quote_commission); }

  /* planner rates: a quote made on the planner page (quotation-WP) keeps its +10% / +5% prices when the studio edits it */
  var MK = "";
  var pr = function (price, key) { return Q.up(price, key, { mk: MK }); };

  function opts(list, cur, skipLabel, key) {
    return (skipLabel ? '<option value="">' + skipLabel + "</option>" : "") + list.map(function (x) {
      return '<option value="' + x.v + '"' + (String(cur) === x.v ? " selected" : "") + ">" + esc(x.label || x.name) + (x.price ? " · " + eur(pr(x.price, key)) : "") + "</option>";
    }).join("");
  }

  function html(p) {
    var a = startAnswers(p), linked = !!p.quote_ref; MK = a.mk || "";
    var team = Q.TEAM.map(function (t) {
      return '<label class="qe-chk"><input type="checkbox" data-team="' + t.v + '"' + (a.team.indexOf(t.v) > -1 ? " checked" : "") + "> " + esc(t.name) + " · " + eur(t.price) + "</label>";
    }).join("");
    var optRows = Q.OPTIONS.map(function (o) {
      var q = a.options[o.v] || 0;
      return '<div class="qe-opt"><label class="qe-chk"><input type="checkbox" data-opt="' + o.v + '"' + (q ? " checked" : "") + "> " + esc(o.name) + " · " + eur(o.nomk ? o.price : pr(o.price, "o")) + (o.unit ? " / " + o.unit : "") + "</label>" +
        (o.max ? '<input class="qe-qty" type="number" min="1" max="' + o.max + '" data-qty="' + o.v + '" value="' + (q || 1) + '" aria-label="Quantity"' + (q ? "" : " disabled") + ">" : "") + "</div>";
    }).join("");
    var hours = function (id, cur) { return '<select id="' + id + '">' + Q.EVENT_HOURS.map(function (h) { return '<option value="' + h.v + '"' + ((cur || "0") === h.v ? " selected" : "") + ">" + esc(h.label) + (h.price ? " · " + eur(pr(h.price, id === "qeWelcome" ? "w" : "b")) : "") + "</option>"; }).join("") + "</select>"; };
    var cmt = startCommission(p), until = untilISO(p);
    return '<section class="cr-card" id="qe"><div class="sh"><h2>Quote editor</h2><span class="pill ' + (linked ? "signed" : "quote") + '">' + (linked ? "Linked to the couple’s page" : "No couple page yet") + "</span></div>" +
      '<p class="hint">' + (linked
        ? "Change anything here, then save: <strong>the couple’s link updates by itself</strong>, there is nothing to resend."
        : "Build the quote here. Saving also creates the couple’s private link (the wedding date and the couple’s email must be filled in below and saved first).") + "</p>" +
      (MK ? '<p class="hint"><strong>Wedding planner rates</strong> (quote made on the planner page): +10% on the wedding day, welcome event and brunch, +5% on options, content creator and privacy. The prices below already include them.</p>' : "") +
      '<div class="qe-grid"><div class="qe-form">' +
        '<label class="fld"><span>Wedding day collection</span><select id="qeColl">' + opts(Q.COLLECTIONS, a.wedding || "", "Choose a collection", "c") + "</select></label>" +
        /* photography: the collections written in Settings, one, several or none (the couple can still add or remove them on their page) */
        (Q.photoReady() ? '<div class="fld" id="qePhoto"><span>Photography collections <small>(tick one, several or none)</small></span>' +
          Q.photoCatalog().packages.map(function (k) { return '<label class="qe-chk"><input type="checkbox" data-qeph="' + k.id + '"' + (Q.photoKey(Q.photoCatalog(), a.photo).split(",").indexOf(k.id) > -1 ? " checked" : "") + "> " + esc(k.name) + " · " + eur(pr(k.price, "f")) + "</label>"; }).join("") + "</div>"
          : '<p class="hint" style="margin:-4px 0 10px">Photography collections: write them in Settings to offer them in website quotes.</p>') +
        '<div class="fld"><span>Team</span>' + team + "</div>" +
        '<div class="grid2"><label class="fld"><span>Welcome event</span>' + hours("qeWelcome", a.welcome) + '</label><label class="fld"><span>Brunch / farewell party</span>' + hours("qeBrunch", a.brunch) + "</label></div>" +
        '<div class="fld"><span>Options</span>' + optRows + "</div>" +
        '<label class="qe-chk"><input type="checkbox" id="qeCreator"' + (a.creator === "1" ? " checked" : "") + "> Content creator, same day edit · " + eur(pr(Q.CREATOR[1].price, "k")) + "</label>" +
        '<label class="fld"><span>Privacy</span><select id="qePrivacy">' + opts(Q.PRIVACY, a.privacy || "A", "", "p") + "</select></label>" +
        travelHTML(p) +
        '<div class="grid2"><div class="fld"><span>Planner commission <small>(private)</small></span><div class="inl"><input id="qeCmt" type="number" min="0" step="any" value="' + esc(cmt) + '" placeholder="0" aria-label="Planner commission"><select id="qeCmtU" aria-label="Commission unit" style="max-width:72px"><option value="eur">€</option><option value="pct">%</option></select></div></div></div>' +
        '<p class="hint" style="margin:-4px 0 0">Commission: added into the prices the couple sees, never shown as a line. A % applies to the quote including travel.</p>' +
        '<div class="grid2"><label class="fld"><span>Issued on</span><input id="qeIssued" type="date" value="' + esc(issuedISO(p)) + '"></label><div class="fld"><span>&nbsp;</span><button class="btn ghost" id="qeToday" type="button">Issue again today</button></div></div>' +
        '<p class="hint" id="qeValid" style="margin:-4px 0 0"></p>' +
        '<div class="qe-free"><strong>Need more than this form?</strong> <a class="btn ghost sm" href="#/tools/quote/from-' + esc(p.id) + '">Edit freely in the quote builder</a><p class="hint" style="margin:6px 0 0">Opens this quote in the Tools builder: change any price, add or remove lines, add video upgrades the client can tick, set the travel amount. Nothing is saved until you press Save there, and the client keeps the same link.</p></div>' +
      '</div><aside class="qe-prev" aria-live="polite"><h3>What the couple sees</h3><div id="qePrev"></div><div id="qePriv"></div></aside></div>' +
      '<div class="acts"><button class="btn" id="qeSave" type="button">Save the quote' + (linked ? " and update the link" : " and create the link") + "</button>" +
      (linked && p.proposal_url ? '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(p.proposal_url) + '">View the couple’s page</a>' +
        '<a class="btn ghost" target="_blank" rel="noopener" title="Opens the page and starts the PDF (choose Save as PDF)" href="' + esc(p.proposal_url.replace("#", "?pdf=1#")) + '">PDF for the planner</a>' : "") + "</div></section>";
  }

  /* what the form says right now */
  function read() {
    var a = Q.blank(); a.mk = MK;
    a.wedding = $("#qeColl").value || null;
    a.photo = $("#qePhoto") ? Q.photoKey(Q.photoCatalog(), $$("#qe [data-qeph]").filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute("data-qeph"); })) || "0" : null;
    a.team = $$("#qe [data-team]").filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute("data-team"); });
    a.welcome = $("#qeWelcome").value; a.brunch = $("#qeBrunch").value;
    $$("#qe [data-opt]").forEach(function (c) {
      var id = c.getAttribute("data-opt"), qty = $('#qe [data-qty="' + id + '"]');
      if (qty) qty.disabled = !c.checked;
      if (c.checked) a.options[id] = qty ? Math.max(1, Math.min(+qty.max || 1, +qty.value | 0 || 1)) : 1;
    });
    a.creator = $("#qeCreator").checked ? "1" : null;
    a.privacy = $("#qePrivacy").value;
    var tm = ($("#qe [name=qeTrv]:checked") || {}).value || "tbc", parts = null, travel = null;
    $("#qeTrvInc").hidden = tm !== "inc"; $("#qeTrvParts").hidden = tm !== "parts";
    if (tm === "inc") travel = +$("#qeTravel").value || 0;
    if (tm === "parts") {
      parts = { flight: +$("#qeFlight").value || 0, stay: +$("#qeStay").value || 0, local: +$("#qeLocal").value || 0 };
      travel = parts.flight + parts.stay + parts.local;
      $("#qeTrvSum").textContent = eur(travel);
    }
    var c = +$("#qeCmt").value || 0, base = Q.total(a);
    var amount = $("#qeCmtU").value === "pct" ? Math.round(c / 100 * (base + (travel || 0))) : Math.round(c);
    return { a: a, travel: travel, commission: Math.max(0, amount), quote: Q.studioQuote(a, { travel: travel, parts: parts, commission: Math.max(0, amount) }) };
  }

  /* Travel and accommodation: to be confirmed (not in the total), included (one amount, the couple reads "Included"),
     or priced (flights, accommodation, local expenses: the couple reads each line with its amount). The parts are read back from the saved lines. */
  function travelHTML(p) {
    var parts = Q.travelPartsOf(p.quote_lines), mode = parts ? "parts" : p.travel_fees == null ? "tbc" : "inc";
    var radio = function (v, label, small) { return '<label class="qe-chk"><input type="radio" name="qeTrv" value="' + v + '"' + (mode === v ? " checked" : "") + "> <strong>" + label + "</strong> <small>" + small + "</small></label>"; };
    var money = function (id, label, v) { return '<label class="fld"><span>' + label + ' (€)</span><input id="' + id + '" type="number" min="0" step="any" value="' + (v ? esc(v) : "") + '" placeholder="0"></label>'; };
    return '<div class="fld"><span>Travel and accommodation</span>' +
      radio("tbc", "To be confirmed", "(the couple reads “TBC”; not in the total)") +
      radio("inc", "Included", "(one amount, added to the total; the couple reads “Included” without the amount)") +
      '<div id="qeTrvInc" style="margin:4px 0 6px 26px;max-width:240px"' + (mode === "inc" ? "" : " hidden") + ">" + money("qeTravel", "Amount", mode === "inc" ? p.travel_fees : "") + "</div>" +
      radio("parts", "Priced", "(flights, accommodation and local expenses, each shown with its amount and added to the total)") +
      '<div id="qeTrvParts" style="margin:4px 0 6px 26px"' + (mode === "parts" ? "" : " hidden") + '><div style="display:grid;grid-template-columns:repeat(3,minmax(0,170px));gap:10px">' +
        money("qeFlight", "Flights", parts && parts.flight) + money("qeStay", "Accommodation", parts && parts.stay) + money("qeLocal", "Local expenses", parts && parts.local) + "</div>" +
        '<p class="hint" style="margin:4px 0 0">Travel total: <strong id="qeTrvSum">' + eur(parts ? parts.flight + parts.stay + parts.local : 0) + "</strong> · a part left at 0 is not shown to the couple</p></div></div>";
  }

  function paint() {
    var r = read(), q = r.quote, el = $("#qePrev");
    if (!el) return;
    if (!r.a.wedding) { el.innerHTML = '<p class="hint">Choose a collection to start the quote.</p>'; $("#qePriv").innerHTML = ""; return; }
    el.innerHTML = '<div class="sumcard">' + q.rows.map(function (x) { return '<div class="srow"><span class="sl">' + esc(x.l) + '</span><span class="sr">' + (x.t === "tbc" ? "TBC" : x.t === "inc" ? "Included" : eur(x.p)) + "</span></div>"; }).join("") +
      '<div class="srow grand"><span class="sl">Total' + (q.travel !== null ? " · travel included" : "") + '</span><span class="sr">' + eur(q.total) + "</span></div></div>";
    $("#qePriv").innerHTML = '<div class="qe-priv"><strong>Private, never shown to the couple</strong>' +
      (q.commission > 0 ? "Planner commission: " + eur(q.commission) + "<br>Left for the studio: <b>" + eur(q.total - q.commission) + "</b>" : "No planner commission.") + "</div>";
    var d = $("#qeIssued").value, until = Q.validUntil(d);
    $("#qeValid").textContent = until ? "Valid for " + Q.VALID_DAYS + " days: until " + C.fmtDate(until) + (until < iso(new Date()) ? " (already expired: the couple cannot sign online until you issue it again)" : ".") : "";
  }

  function wire(p) {
    var root = $("#qe"); if (!root) return;
    root.addEventListener("input", paint); root.addEventListener("change", paint);
    $("#qeToday").onclick = function () { $("#qeIssued").value = iso(new Date()); paint(); };
    paint();
    $("#qeSave").onclick = function () { save(p); };
  }

  function nonce() {
    var a = new Uint8Array(12), s = "";
    crypto.getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += "0123456789abcdefghijklmnopqrstuvwxyz"[a[i] % 36];
    return s;
  }

  function save(p) {
    var r = read(), q = r.quote, a = r.a;
    if (!a.wedding) { toast("Choose a collection first", true); return; }
    var coll = Q.by(Q.COLLECTIONS, a.wedding), ph = Q.webPhotos(a.photo);
    var contracts = S.contracts.filter(function (c) { return c.project_id === p.id && (c.status === "sent" || c.status === "signed"); });
    if (contracts.length && !confirm("A contract was already " + (contracts.some(function (c) { return c.status === "signed"; }) ? "signed" : "sent") + " for this project. It keeps its own amount (" + C.money(contracts[0].amount) + "); only the quote changes. Save anyway?")) return;
    var d = $("#qeIssued").value;
    var row = { id: p.id, quote_sel: Q.selection(a), quote_lines: q.rows, quote_commission: q.commission > 0 ? q.commission : null, travel_fees: q.travel, total: q.total,
      collection: coll ? coll.name + ph.map(function (k) { return " + Photography · " + k.name; }).join("") : p.collection, quote_verified: true };
    /* an expired quote is locked on the couple's page (no change, no sending, no signing): saving an update issues it again today */
    var reissued = false;
    if (p.quote_ref && /^\d{4}-\d{2}-\d{2}$/.test(d) && Q.validUntil(d) < iso(new Date())) { d = iso(new Date()); reissued = true; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d !== issuedISO(p)) row.quote_issued_at = d + "T12:00:00Z";
    else if (!p.quote_issued_at) row.quote_issued_at = p.quote_sent_at || p.created_at || (d + "T12:00:00Z");
    if (!p.quote_ref) {
      /* a quote made by the studio: create the couple's private link (same format as the website quotation) */
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.wedding_date || "") || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(p.couple_email || "")) { toast("Fill in and save the wedding date and the couple’s email first", true); return; }
      var L = Q.blank(); Object.assign(L, a);
      L.names = p.couple_names || ""; L.email = p.couple_email; L.date = p.wedding_date; L.place = p.location || ""; L.venue = p.venue || "";
      L.role = p.planner_name ? "planner" : "couple"; L.planner = p.planner_name || ""; L.nonce = nonce();
      row.quote_ref = L.nonce; row.proposal_url = Q.proposalUrl(L, d ? new Date(d + "T12:00:00").getTime() : Date.now());
      if (p.status === "lead") { row.status = "quote"; row.quote_sent_at = new Date().toISOString(); }
    }
    var btn = $("#qeSave"); btn.disabled = true;
    api.saveProject(row).then(A.reload).then(function () {
      toast(p.quote_ref ? "Quote saved: the couple’s link is up to date" + (reissued ? " (it had expired: issued again today, valid 14 days)" : "") : "Quote saved: the couple’s link is ready (Copy proposal link)");
      A.render();
    }).catch(function (e) {
      btn.disabled = false;
      if (/column|schema cache/i.test(e && e.message || "")) toast("Run the updated docs/crm/schema.sql in Supabase first (new quote columns)", true); else fail(e);
    });
  }

  /* one line for the validation panel: issue date and validity */
  function validityLine(p) {
    var until = untilISO(p);
    return expired(p)
      ? '<p class="hint" style="color:var(--bad)"><strong>Expired on ' + esc(C.fmtDate(until)) + ".</strong> Quotes are valid " + Q.VALID_DAYS + " days: the couple can no longer sign online. Set a new issue date in the quote editor below to reopen it.</p>"
      : '<p class="hint">Issued ' + esc(C.fmtDate(issuedISO(p))) + " · valid until <strong>" + esc(C.fmtDate(until)) + "</strong> (" + Q.VALID_DAYS + " days).</p>";
  }

  /* who opened the couple's link (each visitor types an email first; the proposal page logs it, see docs/crm/schema.sql quote_open) */
  function opensBlock(p) {
    var list = (S.opens || []).filter(function (v) { return v.project_id === p.id; }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    var when = function (ts) { return new Date(ts).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }); };
    if (!list.length) return '<p class="hint">The link has not been opened yet.</p>';
    return '<details class="opens"><summary><strong>Opened ' + list.length + (list.length === 1 ? " time" : " times") + "</strong> · last by " + esc(list[0].email) + " on " + esc(when(list[0].created_at)) + "</summary><ul>" +
      list.slice(0, 20).map(function (v) { return "<li>" + esc(v.email) + " <small>" + esc(when(v.created_at)) + "</small></li>"; }).join("") + (list.length > 20 ? "<li><small>… and " + (list.length - 20) + " earlier</small></li>" : "") + "</ul></details>";
  }

  /* The quote as a free definition for the custom builder (Tools), with everything the website quotation offers:
       - the three collections as packages (the couple's one is the quote's package) with the comparison between them,
       - "Your options" (the website options), "Go further" (extra team, welcome event, brunch, content creator, privacy): each one is a card the client
         can tick or untick on the quote page; the ones the couple chose are already ticked (they count in the total),
       - travel keeps its state (TBC, or its amount).
     Prices are the ones the couple reads now (planner rates and commission already inside); the total stays exactly the same. Nothing is saved here. */
  function toCustom(p) {
    var a = startAnswers(p);
    return Q.webToCustom(a, Array.isArray(p.quote_lines) && p.quote_lines.length ? p.quote_lines : Q.studioQuote(a, { travel: p.travel_fees, commission: +p.quote_commission || 0 }).rows);
  }

  A.quoteEditor = { toCustom: toCustom, html: html, wire: wire, validityLine: validityLine, expired: expired, opensBlock: opensBlock };
})();
