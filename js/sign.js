/* Client signing page: sign.html#<secret token> */
(function () {
  "use strict";
  var C = window.CRMContract, root = document.getElementById("sg");
  var tk = decodeURIComponent((location.hash || "").replace(/^#/, ""));
  var api = tk.indexOf("demo-") === 0 ? CRMData.demo : CRMData.backend;

  function fmtDT(s) { try { return new Date(s).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }); } catch (e) { return s || ""; } }
  function msg(h, p) { root.innerHTML = '<div class="sg-card sg-center"><h1>' + h + "</h1><p>" + p + "</p></div>"; }
  function studioSig(c) {
    return '<div class="sg-sigs"><div><span class="sg-cap">For Chromata Films SARL</span>' +
      (c.studio_signature ? '<img class="sg-sigimg" alt="Chromata Films signature" src="' + C.esc(c.studio_signature) + '">' : '<div class="sg-sigimg sg-blank"></div>') + "</div></div>";
  }

  /* A short email to the studio the moment an agreement is signed (same relay as the quotation page).
     Names, amount and date only: the address and the signature stay in the private database. */
  function notifyStudio(i, c) {
    if (api.kind !== "supabase") return;
    try {
      var fd = new FormData();
      fd.append("_subject", "Agreement signed · " + i.names.trim() + (c.wedding_date ? " · " + C.fmtDate(c.wedding_date) : ""));
      fd.append("_template", "table"); fd.append("_captcha", "false");
      fd.append("name", i.names.trim()); fd.append("email", i.email.trim());
      fd.append("Agreement", c.title || ""); fd.append("Amount", c.amount ? C.money(c.amount) : "");
      fd.append("Wedding date", C.fmtDate(c.wedding_date)); fd.append("Venue", [c.venue, c.location].filter(Boolean).join(", "));
      fd.append("Next step", "Open the back office (crm.html). The project is now Awaiting payment and the payment schedule has been created.");
      fetch("https://formsubmit.co/ajax/contact@chromatafilms.com", { method: "POST", headers: { Accept: "application/json" }, body: fd, keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  if (!tk || tk.length < 16) { msg("Link not valid", "This signing link is incomplete. Please use the link from your email, or write to us."); return; }

  api.publicContract(tk).then(function (c) {
    if (!c) { msg("Link not valid", "We could not find this agreement. It may not have been sent yet, or the link is incorrect. Please write to us and we will send a new one."); return; }
    var head = '<div class="sg-card"><p class="sg-kicker">Wedding film agreement</p><h1>' + C.esc(c.couple_names) + "</h1>" +
      '<p class="sg-meta">' + C.esc(C.fmtDate(c.wedding_date)) + (c.venue ? " · " + C.esc(c.venue) : "") + (c.location ? ", " + C.esc(c.location) : "") + "</p></div>";

    if (c.status === "signed") {
      root.innerHTML = head + '<div class="sg-card sg-doc"><div class="sg-title">' + C.esc(c.title) + "</div>" + C.render(c.signed_body || c.body) + studioSig(c) +
        '<div class="sg-sigs"><div><span class="sg-cap">THE CLIENT</span><img class="sg-sigimg" alt="Client signature" src="' + C.esc(c.signature || "") + '"></div></div></div>' +
        '<div class="sg-card sg-done"><div class="sg-check">&#10003;</div><h2>Signed. Thank you.</h2>' +
        "<p>Signed by <strong>" + C.esc(c.signed_name) + "</strong> on " + C.esc(fmtDT(c.signed_at)) + ". The studio has been informed and your date is now confirmed. Payment details are in the agreement.</p>" +
        '<button class="sg-btn sg-btn--line" type="button" onclick="window.print()">Save or print a copy</button></div>';
      return;
    }

    var list = C.countries(), country = list.length
      ? '<select id="sgCountry" required><option value="">Select…</option>' + list.map(function (n) { return "<option>" + C.esc(n) + "</option>"; }).join("") + "</select>"
      : '<input id="sgCountry" type="text" autocomplete="country-name" maxlength="80" required>';

    root.innerHTML = head + '<div class="sg-card sg-doc"><div class="sg-title">' + C.esc(c.title) + "</div>" + C.render(c.body) + "</div>" +
      '<form class="sg-card sg-form" id="sgForm" novalidate><h2>THE CLIENT</h2>' +
      '<label class="sg-fld"><span>Full name(s)</span><input id="sgName" type="text" autocomplete="name" maxlength="160" placeholder="Emma Laurent &amp; James Smith" value="' + C.esc(c.couple_names || "") + '" required></label>' +
      '<label class="sg-fld"><span>Email</span><input id="sgEmail" type="email" autocomplete="email" maxlength="160" placeholder="you@email.com" value="' + C.esc(c.couple_email || "") + '" required></label>' +
      '<label class="sg-fld"><span>Address</span><textarea id="sgAddr" rows="3" autocomplete="street-address" maxlength="300" placeholder="Street, postcode, city" required></textarea></label>' +
      '<label class="sg-fld"><span>Country of residence</span>' + country + "</label>" +
      studioSig(c) +
      '<div class="sg-fld"><span>Your signature <button type="button" class="sg-link" id="sgClear">Clear</button></span><canvas id="sgPad" class="sg-pad" aria-label="Draw your signature here"></canvas><small>Draw with your finger, a pen or the mouse.</small></div>' +
      '<label class="sg-check-row"><input type="checkbox" id="sgOk"><span>I have read this agreement and accept it. I understand that my typed details and drawn signature, with the date and time, count as my electronic signature.</span></label>' +
      '<p class="sg-err" id="sgErr" role="alert"></p>' +
      '<button class="sg-btn" id="sgGo" type="submit" disabled>Sign the agreement</button></form>';

    var $ = function (s) { return document.getElementById(s); };
    var go = $("sgGo"), err = $("sgErr");
    var pad = C.signaturePad($("sgPad"), check);
    function info() { return { names: $("sgName").value, email: $("sgEmail").value, address: $("sgAddr").value, country: $("sgCountry").value }; }
    function check() {
      var i = info();
      go.disabled = !(i.names.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(i.email.trim()) && i.address.trim().length >= 5 && i.country.trim().length >= 2 && $("sgOk").checked && !pad.isEmpty());
    }
    ["sgName", "sgEmail", "sgAddr", "sgCountry"].forEach(function (id) { $(id).addEventListener("input", check); $(id).addEventListener("change", check); });
    $("sgOk").addEventListener("change", check);
    $("sgClear").addEventListener("click", function () { pad.clear(); });
    $("sgForm").addEventListener("submit", function (e) {
      e.preventDefault(); if (go.disabled) return;
      go.disabled = true; go.textContent = "Signing…"; err.textContent = "";
      var who = info();
      // the studio can still edit a sent agreement: never sign a version the client has not read
      api.publicContract(tk).then(function (now) {
        if (now && now.status === "sent" && (now.body !== c.body || now.title !== c.title || +now.amount !== +c.amount)) {
          var e2 = new Error("changed"); e2.changed = true; throw e2;
        }
        return api.sign(tk, who, pad.png(), navigator.userAgent);
      }).then(function () { notifyStudio(who, c); location.reload(); }, function (x) {
        if (x && x.changed) {
          err.textContent = "Chromata Films has just updated this agreement. The page will now reload so you can read the new version before signing.";
          setTimeout(function () { location.reload(); }, 4000);
          return;
        }
        throw x;
      })
        .catch(function (x) { err.textContent = "We could not record your signature: " + x.message + ". Please try again or write to us."; go.textContent = "Sign the agreement"; check(); });
    });
    check();
  }).catch(function () { msg("Something went wrong", "We could not load the agreement. Please check your connection and try again."); });
})();
