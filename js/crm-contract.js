/* Chromata CRM — contract template + rendering (shared by the back office and the client signing page).
   The default template below is the studio's own selling conditions (Swiss law). It can be edited in the
   back office under Settings; bank details are kept in the database, never in this public file. */
(function (w) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var eur = function (n) { return "€" + Math.round(+n || 0).toLocaleString("en-GB"); };
  var money = function (n) { return (Math.round((+n || 0) * 100) / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 }) + " EUR"; };
  function fmtDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(s || "")) return s || "[date to be confirmed]";
    var d = new Date(s.slice(0, 10) + "T12:00:00");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }

  /* Tokens: {{couple}} {{collection}} {{date}} {{venue}} {{location}} {{total}} {{deposit}} {{balance}} {{balance_due}} {{bank_details}} */
  var DEFAULT_TEMPLATE = [
    "## Parties",
    "This contract is made between Chromata Films SARL (“Chromata Films”) and {{couple}} (“THE CLIENT”).",
    "Collection: {{collection}}",
    "Wedding date: {{date}}",
    "Venue: {{venue}}, {{location}}",
    "",
    "## 1. ENTIRE AGREEMENT",
    "This contract contains the entire understanding between Chromata Films and THE CLIENT. It supersedes all prior contracts, representations and arrangements, whether oral or written, made by either party in relation to the engagement herein. Where there are any inconsistent terms in any prior agreement, the terms in this contract shall supersede those inconsistent terms. This contract shall not be altered, modified, supplemented or amended except in writing.",
    "",
    "## 2. RESERVATION",
    "Upon your signature and once the first payment has been received, Chromata Films will reserve the time and date agreed upon, and will ensure a full crew is available for that time and date as per the chosen collection(s). For this reason, unless due to Chromata Films’ fraud, negligence or willful default, the Reservation payment of 50% is non-refundable and non-transferable, even if the date is changed or the wedding cancelled for any reason, including acts of God, fire, strike and/or extreme weather or pandemic (see 14bis). The Reservation payment is to be paid at the time of signing the contract and is applied towards the contracted videography collection(s). THE CLIENT understands and agrees that the entire amount owed for the videography collection(s) described in this contract is due six weeks ahead of the scheduled videoshoot.",
    "",
    "## 3. CANCELLATION",
    "In the event that THE CLIENT elects to terminate any portion of the wedding cinematography services as delineated in this contract, the full payment shall be forfeited in its entirety to the videographer and shall be deemed non-refundable.",
    "",
    "## 4. CHARGEABLE HOURS",
    "Hours are chargeable provided that the videographer is present during the event. Any break equivalent to 1 hour or more during the event will be chargeable at 1,200 EUR per hour.",
    "",
    "## 5. ARTISTIC DIRECTION",
    "Chromata Films reserves all rights in relation to art direction of videography, video post-processing and editing, including music choices. If THE CLIENT decides to request changes (change of a speech, changing some shots, changing a ceremony portion, etc., no more than three small changes at maximum), a price for the requested modifications needs to be fixed, approved and paid in advance. If no changes are requested within two weeks after delivery, the video delivered is considered final.",
    "",
    "## 6. VIDEOS, PRINTS, IMAGES AND COPYRIGHTS",
    "The videos or prints produced belong to Chromata Films and are protected by the Swiss Federal Act on Copyright and Related Rights (CopA) and shall not be reproduced in any manner without Chromata Films’ prior written permission. Upon final payment by THE CLIENT, limited copyright ownership, which is unfettered, perpetual and royalty-free, of the resulting images will be transferred to THE CLIENT under the following conditions:",
    "∙ All videos of any kind, prints and/or images are the property of THE CLIENT for personal use only. THE CLIENT shall not reproduce, publish, distribute and/or sell any videos, prints and/or images for profit.",
    "∙ THE CLIENT shall obtain prior written permission from, and compensate, Chromata Films should THE CLIENT desire to reproduce, publish, distribute and/or sell any videos, prints and/or images for profit. THE CLIENT shall notify Chromata Films forthwith upon knowledge of any third party reproducing, publishing and/or selling any videos, prints and/or images for profit.",
    "∙ THE CLIENT shall obtain written permission from Chromata Films before digitally altering, processing or making any other type of amendment to any videos, prints and/or images produced by Chromata Films.",
    "",
    "## 7. MODEL RELEASE",
    "THE CLIENT hereby irrevocably assigns, transfers, and grants to Chromata Films and its duly authorized legal representatives a perpetual, unrestricted, and exclusive right to claim, assert, and enforce copyright ownership in and to all videos, images, and other audiovisual materials comprising the entire coverage of the Event.",
    "",
    "## 8. EXCLUSIVITY / GUEST VIDEOGRAPHY",
    "It is understood that Chromata Films will act as the sole and exclusive wedding videographer on the day of the videoshoot. We decline any responsibility regarding the quality of footage if any other team is brought to the event.",
    "",
    "## 9. GUEST COOPERATION",
    "THE CLIENT is responsible for the proper conduct of their guests. Chromata Films will not tolerate any improper, abusive, unruly and/or discourteous behaviour. Chromata Films will not be obliged to share its time or compete with any other videographers for the attention of the subjects. Improper, abusive, unruly and/or discourteous guest conduct that interferes with videography may seriously affect the quality of the videos taken and increase the number of times videos must be retaken. Should THE CLIENT be unable to control the conduct of their guests, and/or any of THE CLIENT’s guests damage the videographer’s equipment and/or tools, the videographer shall be entitled to leave the event premises and/or terminate the engagement immediately without any notice to THE CLIENT. In such an event, there shall be no refund and THE CLIENT shall indemnify and hold harmless Chromata Films against any claim, loss, damage and/or any other liability, including any third party liability, arising out of, relating directly and/or indirectly to and/or in connection with such termination.",
    "",
    "## 10. COMPLETION SCHEDULE",
    "Digital processing takes approximately 8 to 12 weeks for the highlight film; the feature film is generally processed in the following 4 to 8 weeks after the highlight, subject to the videographer’s workload. Where additional time is necessary, thereby a need to vary the completion schedule, Chromata Films shall notify THE CLIENT by providing written notice.",
    "",
    "## 11. PAYMENTS",
    "THE CLIENT shall pay Chromata Films 50% of the total at the time of signing and the remaining 50% six weeks prior to the event. Where timely payment is not received, interest at 5% per annum shall apply to any unpaid monies, and Chromata Films may send payment reminders to THE CLIENT by email. Subject to Full Payment being made, Chromata Films shall have a lien and charge over the video taken during the wedding coverage, and shall have the right not to provide any of the images to THE CLIENT.",
    "THE CLIENT acknowledges that they are not the owner of the videos and images unless Full Payment has been made.",
    "",
    "## 12. FINAL COLLECTION",
    "Chromata Films will produce the films and any additional material once post-processing is completed, subject to clause 10. Chromata Films will provide a cloud storage link with the Full HD films edited. RAW footage can be sent over for an additional fee of 5,490 EUR, which can be discussed. The films and additional materials (if any) are known as the “deliverables”.",
    "",
    "## 13. MODE OF PAYMENT",
    "Payment may be deposited into the following bank account:",
    "{{bank_details}}",
    "",
    "## 14. LIMIT OF LIABILITY",
    "Chromata Films shall not be liable to THE CLIENT for any severe medical, natural, and/or any other emergencies directly or indirectly resulting in and/or flood, fire, warfare, adverse changes to laws or regulations prohibiting videography, electrical failure, strikes by suppliers, and/or conditions beyond Chromata Films’ control (a “Force Majeure event”), preventing the performance of this contract. Chromata Films shall inform THE CLIENT as soon as reasonably practicable upon the occurrence of a Force Majeure event.",
    "Notwithstanding anything to the contrary in this contract, Chromata Films’ liability, whether in contract, tort or otherwise, shall not exceed the total amount received by Chromata Films from THE CLIENT under this contract.",
    "",
    "## 14bis. PANDEMIC",
    "Chromata Films shall not be liable to THE CLIENT for any pandemic occurring at the time of or during the preparation of the event. If a strict lockdown is put in place by the authorities, or the number of guests available to attend is below 60% of the original number because of travel restrictions / ban, THE CLIENT shall postpone to a new date without any limitation in time. The deposit will be kept and moved to the new date chosen. Chromata Films will try its best to accommodate a mutual date, even by proposing some if needed, so that the Chromata Films team can be there to document the wedding. If no mutual date can be found, the deposit shall be kept by Chromata Films.",
    "",
    "## 15. INDEMNITY",
    "THE CLIENT shall jointly and severally indemnify Chromata Films against all actions, suits, causes of action, claims or demands brought by any person against Chromata Films (Third Party Claim) if that Third Party Claim arises out of or is in any way connected with the outfits, travel or photoshoot, including any legal costs incurred under any circumstances.",
    "Should there be any Third Party Claim brought against Chromata Films arising out of or in connection with the matters mentioned in this clause, THE CLIENT guarantees and indemnifies Chromata Films even if THE CLIENT: (a) does not sign or does not properly execute this agreement and/or any other document; (b) does not become liable under this agreement; (c) stops being liable or is discharged from liability, whether by agreement with THE CLIENT and/or because of any principle of law or equity; or (d) is ever incapacitated.",
    "",
    "## 16. ABILITY TO TRAVEL",
    "THE CLIENT unconditionally guarantees and warrants to Chromata Films that they are fit for travel. Any medical documents required for the purposes of clearance of travel shall be provided to Chromata Films in writing prior to any travel arrangements being made by Chromata Films.",
    "",
    "## 17. NON-GUARANTEE",
    "Chromata Films shall not be liable to THE CLIENT for any videos ruined due to any cause beyond Chromata Films’ control, including but not limited to any improper, abusive, unruly and/or discourteous behaviour of any third party.",
    "",
    "## 18. SEVERABILITY",
    "If any provision of this contract is held to be invalid or unenforceable under the law, the validity of this contract shall not be affected and the other provisions of this contract shall remain in full force and effect.",
    "",
    "## 19. GOVERNING LAW AND JURISDICTION",
    "This contract is governed by Swiss law, in particular the Swiss Code of Obligations (CO), to the exclusion of its conflict-of-laws rules. The courts of Geneva, Switzerland have exclusive jurisdiction, subject to any mandatory place of jurisdiction provided by law.",
    "",
    "## 20. ELECTRONIC SIGNATURE",
    "The parties agree that this contract may be concluded and signed electronically. The electronic signature of THE CLIENT, together with the date and time of signature, is valid and binding as a handwritten signature to the extent permitted by law.",
    "",
    "## Payment schedule",
    "To be paid upon signature ({{deposit_pct}}%): {{deposit}}, to be received by Chromata Films SARL.",
    "To be paid 6 weeks prior to the event ({{balance_pct}}%): {{balance}}{{balance_due}}, to be received by Chromata Films SARL.",
    "TOTAL: {{total}} (VAT 0.00% if outside of Switzerland or not Swiss people).",
    "",
    "We have read and understood the terms above. We hereby agree to the terms of this contract."
  ].join("\n");

  function fill(tpl, v) { return String(tpl).replace(/\{\{(\w+)\}\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }

  /* The studio has three bank accounts (Settings): EUR (default), CHF and USD. Each project says which one to give. */
  var BANK_KEYS = { EUR: "bank_details", CHF: "bank_details_chf", USD: "bank_details_usd" };
  function bankKey(account) { return BANK_KEYS[account] || BANK_KEYS.EUR; }
  function bankFor(settings, account) { var t = (settings || {})[bankKey(account)]; return t && t.trim() ? t.trim() : ""; }

  /* settings = { contract_template, bank_details, bank_details_chf, bank_details_usd } (from the database; all optional) */
  /* Payment plans of a contract (contracts.pay_plan): "split" = 50% on signature + 50% six weeks before the event (default),
     "full" = 100% on signature. The database builds the payment schedule from it when the client signs. */
  var PLANS = { split: "50% on signature, 50% six weeks before the event", full: "100% on signature" };
  /* percentage paid on signature: contracts.pay_pct (any value 0-100); older contracts only have pay_plan */
  function pctOf(plan, pct) { var n = pct === "" || pct == null ? NaN : +pct; return isFinite(n) ? Math.min(100, Math.max(0, n)) : (plan === "full" ? 100 : 50); }
  function nice(n) { return String(Math.round(n * 100) / 100); }
  function planLabel(c) { var f = pctOf(c.pay_plan, c.pay_pct); return f >= 100 ? PLANS.full : nice(f) + "% on signature, " + nice(100 - f) + "% six weeks before the event"; }
  function vars(p, amount, settings, plan, pct) {
    settings = settings || {};
    var f = pctOf(plan, pct), fee = +amount || +p.total || 0, full = f >= 100, dep = Math.round(fee * f) / 100, bal = Math.round((fee - dep) * 100) / 100;
    var due = "";
    if (!full && /^\d{4}-\d{2}-\d{2}/.test(p.wedding_date || "")) { var d = new Date(p.wedding_date.slice(0, 10) + "T12:00:00"); d.setDate(d.getDate() - 42); due = " (due " + fmtDate(d.toISOString().slice(0, 10)) + ")"; }
    return {
      couple: p.couple_names || "[couple names]", client: p.couple_names || "[client names]", collection: p.collection || "[collection]", date: fmtDate(p.wedding_date), venue: p.venue || "[venue]", location: p.location || "",
      total: fee ? money(fee) : "[amount]", deposit: fee ? money(dep) : "[amount]", balance: fee ? money(bal) : "[amount]", balance_due: due, deposit_pct: nice(f), balance_pct: nice(100 - f),
      bank_details: bankFor(settings, p.bank_account) || "[Bank details: add them in the back office, Settings]"
    };
  }
  /* templates saved before the percentages were adjustable say "(50%)" next to the two amounts: make those follow the schedule too */
  function pctTokens(t) { return String(t).replace(/\(\s*50\s*%\s*\)(\s*:\s*\{\{deposit\}\})/g, "({{deposit_pct}}%)$1").replace(/\(\s*50\s*%\s*\)(\s*:\s*\{\{balance\}\})/g, "({{balance_pct}}%)$1"); }
  /* A custom quote names its own kind of event (same rule as accept_quote in schema.sql). */
  function titleFor(p) {
    var k = p.quote_custom && String(p.quote_custom.kind || "").trim();
    return (k ? k.slice(0, 60) + " film agreement" : "Wedding film agreement") + " · " + (p.couple_names || "Clients");
  }
  function build(p, amount, settings, plan, pct) {
    settings = settings || {};
    var body = fill(pctTokens(settings.contract_template && settings.contract_template.trim() ? settings.contract_template : DEFAULT_TEMPLATE), vars(p, amount, settings, plan, pct));
    return { title: titleFor(p), body: body };
  }
  /* The studio's own contract (imported file): the same {{tokens}} are filled in, the rest is kept word for word. */
  function fillText(text, p, amount, settings, plan, pct) { return fill(pctTokens(text), vars(p, amount, settings, plan, pct)); }

  /* "## Heading" lines (any number of #) become sub-headings, "- " lines bullets, **text** bold; everything else keeps its line breaks. */
  function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"); }
  function render(body) {
    return String(body || "").split("\n").map(function (l) {
      var h = /^#{1,6} (.*)$/.exec(l);
      if (h) return "<h3>" + inline(h[1].replace(/\*\*/g, "")) + "</h3>";
      var b = /^\s*[-*•] (.*)$/.exec(l);
      if (b) return '<p class="li">• ' + inline(b[1]) + "</p>";
      return l.trim() ? "<p>" + inline(l) + "</p>" : "";
    }).join("");
  }

  /* ---------- import of the studio's own contract: .docx (Word), .md or .txt -> the plain text used by the editor ---------- */
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  /* reads one file out of a .zip (a .docx is a zip) without any library: the browser's DecompressionStream inflates it */
  function unzipEntry(buf, wanted) {
    var b = new Uint8Array(buf), e = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) return Promise.reject(new Error("This file is not a Word .docx document."));
    var n = u16(b, e + 10), o = u32(b, e + 16);
    for (var k = 0; k < n && u32(b, o) === 0x02014b50; k++) {
      var method = u16(b, o + 10), size = u32(b, o + 20), nl = u16(b, o + 28), xl = u16(b, o + 30), cl = u16(b, o + 32), lo = u32(b, o + 42);
      var name = new TextDecoder().decode(b.subarray(o + 46, o + 46 + nl));
      if (name === wanted) {
        var start = lo + 30 + u16(b, lo + 26) + u16(b, lo + 28), data = b.subarray(start, start + size);
        if (method === 0) return Promise.resolve(new TextDecoder().decode(data));
        if (method !== 8 || typeof DecompressionStream === "undefined") return Promise.reject(new Error("This browser cannot open .docx files. Save the contract as .md or .txt, or paste the text."));
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      }
      o += 46 + nl + xl + cl;
    }
    return Promise.reject(new Error("This file is not a Word .docx document."));
  }
  var WNS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  function wAttr(el, name) { return el ? (el.getAttributeNS(WNS, name) || el.getAttribute("w:" + name)) : null; }
  function wKid(el, name) { for (var c = el && el.firstElementChild; c; c = c.nextElementSibling) if (c.localName === name) return c; return null; }
  function isOn(el) { if (!el) return false; var v = wAttr(el, "val"); return v == null || !/^(0|false|off|none)$/i.test(v); }
  /* Word's automatic numbering ("1.", "a)", "ii.", bullets) lives in word/numbering.xml; counters are kept per list */
  function roman(n) { var r = "", v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1], l = ["m", "cm", "d", "cd", "c", "xc", "l", "xl", "x", "ix", "v", "iv", "i"]; for (var i = 0; i < v.length; i++) while (n >= v[i]) { r += l[i]; n -= v[i]; } return r; }
  function letter(n) { var r = ""; while (n > 0) { n--; r = String.fromCharCode(97 + n % 26) + r; n = Math.floor(n / 26); } return r; }
  function numFormat(n, fmt) {
    if (/^lowerLetter$/.test(fmt)) return letter(n);
    if (/^upperLetter$/.test(fmt)) return letter(n).toUpperCase();
    if (/^lowerRoman$/.test(fmt)) return roman(n);
    if (/^upperRoman$/.test(fmt)) return roman(n).toUpperCase();
    return String(n);
  }
  function numberingOf(xml) {
    var lists = {}, abs = {};
    if (!xml) return lists;
    var d = new DOMParser().parseFromString(xml, "application/xml");
    Array.prototype.forEach.call(d.getElementsByTagNameNS(WNS, "abstractNum"), function (a) {
      var lv = {};
      for (var l = a.firstElementChild; l; l = l.nextElementSibling) if (l.localName === "lvl")
        lv[wAttr(l, "ilvl")] = { fmt: wAttr(wKid(l, "numFmt"), "val") || "decimal", text: wAttr(wKid(l, "lvlText"), "val") || "", start: +(wAttr(wKid(l, "start"), "val") || 1) };
      abs[wAttr(a, "abstractNumId")] = lv;
    });
    Array.prototype.forEach.call(d.getElementsByTagNameNS(WNS, "num"), function (n) { lists[wAttr(n, "numId")] = abs[wAttr(wKid(n, "abstractNumId"), "val")]; });
    return lists;
  }
  function docxToText(xml, numXml) {
    var doc = new DOMParser().parseFromString(xml, "application/xml"), out = [], lists = numberingOf(numXml), counts = {};
    var paras = doc.getElementsByTagNameNS(WNS, "p");
    for (var i = 0; i < paras.length; i++) {
      var p = paras[i], pPr = wKid(p, "pPr"), style = wAttr(wKid(pPr, "pStyle"), "val") || "";
      var heading = /^(heading|titre|title|berschrift|subtitle|sous-titre)/i.test(style) || !!wKid(pPr, "outlineLvl");
      var numPr = wKid(pPr, "numPr"), numId = wAttr(wKid(numPr, "numId"), "val"), ilvl = +(wAttr(wKid(numPr, "ilvl"), "val") || 0), label = "";
      var bullet = !heading && (!!numPr || /list/i.test(style));
      if (numPr && numId && numId !== "0") {
        var lv = lists[numId], cur = lv && lv[ilvl];
        if (!cur || cur.fmt === "bullet") label = heading ? "" : "-";
        else if (cur.fmt !== "none") {
          var cn = counts[numId] = counts[numId] || [];
          cn[ilvl] = cn[ilvl] == null ? cur.start : cn[ilvl] + 1;
          cn.length = ilvl + 1;   // a new item restarts the sub-levels below it
          label = cur.text.replace(/%(\d)/g, function (m, k) { var L = lv[k - 1] || {}; return numFormat(cn[k - 1] == null ? (L.start || 1) : cn[k - 1], L.fmt); });
        }
        bullet = false;
      }
      var segs = [];
      /* runs, including those inside hyperlinks, insertions and smart tags; text inside drawings/text boxes is skipped */
      var runs = p.getElementsByTagNameNS(WNS, "r");
      for (var r = 0; r < runs.length; r++) {
        var run = runs[r], owner = run.parentNode;
        while (owner && owner !== p && owner.localName !== "p") owner = owner.parentNode;
        if (owner !== p) continue;
        var rPr = wKid(run, "rPr"), bold = isOn(wKid(rPr, "b")), t = "";
        for (var c = run.firstElementChild; c; c = c.nextElementSibling) {
          if (c.localName === "t") t += c.textContent;
          else if (c.localName === "tab") t += "\t";
          else if (c.localName === "br" || c.localName === "cr") t += "\n";
          else if (c.localName === "noBreakHyphen") t += "-";
        }
        if (!t) continue;
        if (segs.length && segs[segs.length - 1].b === bold) segs[segs.length - 1].t += t; else segs.push({ b: bold, t: t });
      }
      var line = segs.map(function (s) {
        if (heading || !s.b || !s.t.trim()) return s.t;
        var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.t);
        return m[1] + "**" + m[2] + "**" + m[3];
      }).join("");
      line.split("\n").forEach(function (l, j) {
        l = l.replace(/\s+$/, "");
        if (heading && l.trim()) out.push("## " + (j === 0 && label ? label + " " : "") + l.trim().replace(/^#+\s*/, ""));
        else if (label && l.trim() && j === 0) out.push(label + " " + l.trim());
        else if (bullet && l.trim() && j === 0) out.push("- " + l.trim());
        else out.push(l);
      });
    }
    return tidy(out.join("\n"));
  }
  /* Markdown: every heading level becomes "## " (one sub-heading level in the contract), "* " lists become "- " */
  function mdToText(s) {
    return tidy(String(s).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n").map(function (l) {
      var h = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(l);
      if (h) return "## " + h[1].replace(/\*\*/g, "");
      return l.replace(/^(\s*)[*+] /, "$1- ").replace(/__(.+?)__/g, "**$1**");
    }).join("\n"));
  }
  function tidy(s) { return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); }
  /* file = a File from <input type=file>. Resolves with the contract text, or rejects with a message the studio can read. */
  function importFile(file) {
    var n = (file && file.name || "").toLowerCase();
    if (/\.docx$/.test(n)) return file.arrayBuffer().then(function (buf) {
      return Promise.all([unzipEntry(buf, "word/document.xml"), unzipEntry(buf, "word/numbering.xml").catch(function () { return ""; })]);
    }).then(function (x) { return docxToText(x[0], x[1]); });
    if (/\.(md|markdown|txt)$/.test(n)) return file.text().then(mdToText);
    if (/\.doc$/.test(n)) return Promise.reject(new Error("Old .doc files cannot be read. In Word, use File > Save as > Word document (.docx), then import that file."));
    return Promise.reject(new Error("Please choose a .docx, .md or .txt file."));
  }

  /* All countries, in English, from the browser itself. Falls back to a plain text box when unsupported. */
  function countries() {
    try {
      var dn = new Intl.DisplayNames(["en"], { type: "region" }), out = [], A = 65;
      for (var i = 0; i < 26; i++) for (var j = 0; j < 26; j++) {
        var code = String.fromCharCode(A + i, A + j), n = dn.of(code);
        if (n && n !== code && !/Unknown Region/i.test(n)) out.push(n);
      }
      return out.filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(function (a, b) { return a.localeCompare(b); });
    } catch (e) { return []; }
  }

  /* Hand-drawn signature on a canvas (mouse, touch or pen). Returns controls. */
  function signaturePad(canvas, onChange) {
    var ctx = canvas.getContext("2d"), drawing = false, last = null, empty = true;
    function size() {
      var r = canvas.getBoundingClientRect(), dpr = Math.min(2, w.devicePixelRatio || 1);
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#16130F";
      empty = true;
    }
    function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    canvas.addEventListener("pointerdown", function (e) { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); e.preventDefault(); });
    canvas.addEventListener("pointermove", function (e) {
      if (!drawing) return;
      var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p;
      if (empty) { empty = false; onChange && onChange(false); }
      e.preventDefault();
    });
    var end = function () { drawing = false; };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    size();
    return {
      clear: function () { ctx.clearRect(0, 0, canvas.width, canvas.height); empty = true; onChange && onChange(true); },
      isEmpty: function () { return empty; },
      png: function () { return canvas.toDataURL("image/png"); }
    };
  }

  w.CRMContract = { DEFAULT_TEMPLATE: DEFAULT_TEMPLATE, bankKey: bankKey, bankFor: bankFor, build: build, fillText: fillText, titleFor: titleFor, PLANS: PLANS, pctOf: pctOf, planLabel: planLabel, importFile: importFile, docxToText: docxToText, mdToText: mdToText, render: render, esc: esc, eur: eur, money: money, fmtDate: fmtDate, countries: countries, signaturePad: signaturePad };
})(window);
