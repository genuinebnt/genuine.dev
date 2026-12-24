/* Standalone runtime for the redesign boards, so they open in a plain browser.
   The canvas (claude.ai) serves its own support.js; this one implements just the subset the boards use:
   {{holes}}, <sc-for>, <sc-if>, <dc-import>, <helmet>, on* events, and `class Component extends DCLogic`
   with setState / componentDidMount / componentWillUnmount. Imported boards come from dc-files.js
   (regenerate with `python3 bundle.py`), so pages also work from file:// without a server.
   Re-renders patch the DOM in place, so CSS transitions and input focus survive a state change. */
(function () {
  "use strict";
  var hide = document.createElement("style");
  hide.textContent = "x-dc{display:none!important}";
  document.head.appendChild(hide);

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === "function" ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this.__inst) this.__inst.schedule();
  };
  DCLogic.prototype.forceUpdate = function () { if (this.__inst) this.__inst.schedule(); };
  DCLogic.prototype.renderVals = function () { return {}; };
  window.DCLogic = DCLogic;

  var EVENTS = { onclick: "click", onchange: "input", oninput: "input", onkeydown: "keydown", onsubmit: "submit" };
  var BOOL = { disabled: 1, checked: 1, hidden: 1, selected: 1, readonly: 1, autofocus: 1, open: 1 };
  var parsed = {};
  var helmetsDone = {};

  function parseFile(name) {
    if (parsed[name]) return parsed[name];
    var src = (window.DC_FILES || {})[name];
    if (!src) { console.warn("[dc] missing " + name + " (run bundle.py)"); return null; }
    var doc = new DOMParser().parseFromString(src, "text/html");
    return (parsed[name] = fromDoc(doc, name));
  }

  function fromDoc(doc, name) {
    var tpl = doc.querySelector("x-dc");
    var script = doc.querySelector("script[data-dc-script]");
    var defaults = {};
    try {
      var decl = JSON.parse((script && script.getAttribute("data-props")) || "{}");
      Object.keys(decl).forEach(function (k) { if (k[0] !== "$" && decl[k] && "default" in decl[k]) defaults[k] = decl[k].default; });
    } catch (e) { console.warn("[dc] bad data-props in " + name, e); }
    var Cls = DCLogic;
    if (script) {
      try { Cls = new Function("DCLogic", script.textContent + "\n;return Component;")(DCLogic); }
      catch (e) { console.error("[dc] script error in " + name, e); }
    }
    return { name: name, tpl: tpl, Cls: Cls, defaults: defaults };
  }

  function applyHelmet(file) {
    if (!file.tpl || helmetsDone[file.name]) return;
    helmetsDone[file.name] = 1;
    var h = file.tpl.querySelector("helmet");
    if (!h) return;
    Array.prototype.forEach.call(h.children, function (n) {
      var copy = document.createElement(n.tagName.toLowerCase());
      Array.prototype.forEach.call(n.attributes, function (a) { copy.setAttribute(a.name, a.value); });
      copy.textContent = n.textContent;
      document.head.appendChild(copy);
    });
  }

  // ---- holes ------------------------------------------------------------------
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function lookup(expr, scope) {
    if (expr === "true") return true;
    if (expr === "false") return false;
    if (expr === "null") return null;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split(".");
    var v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function raw(str, scope) {
    var m = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(str);
    return m ? lookup(m[1], scope) : interp(str, scope);
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, e) { var v = lookup(e, scope); return v == null ? "" : String(v); });
  }

  // ---- instances -----------------------------------------------------------------
  function Instance(file, props, host) {
    this.file = file; this.host = host; this.children = {};
    this.logic = new file.Cls(Object.assign({}, file.defaults, props));
    if (!this.logic.state) this.logic.state = {};
    this.logic.__inst = this;
    this.pending = false;
  }
  Instance.prototype.schedule = function () {
    var self = this;
    if (self.pending) return;
    self.pending = true;
    Promise.resolve().then(function () { self.pending = false; self.root().render(); });
  };
  Instance.prototype.root = function () { var r = this; while (r.parent) r = r.parent; return r; };
  Instance.prototype.build = function () {
    var vals;
    try { vals = this.logic.renderVals() || {}; } catch (e) { console.error("[dc] renderVals in " + this.file.name, e); vals = {}; }
    var frag = document.createDocumentFragment();
    this.seen = 0;
    var kids = this.file.tpl ? this.file.tpl.childNodes : [];
    for (var i = 0; i < kids.length; i++) build(kids[i], vals, this, frag);
    return frag;
  };
  Instance.prototype.render = function () {
    var frag = this.build();
    morphChildren(this.host, frag);
    if (!this.mounted) {
      this.mounted = true;
      mountAll(this);
    }
  };
  function mountAll(inst) {
    Object.keys(inst.children).forEach(function (k) { var c = inst.children[k]; if (!c.mounted) { c.mounted = true; mountAll(c); } });
    if (inst.logic.componentDidMount) try { inst.logic.componentDidMount(); } catch (e) { console.error(e); }
  }

  // ---- build: template node -> DOM ------------------------------------------------
  function build(node, scope, inst, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === "helmet" || tag === "script") return;
    if (tag === "sc-for") {
      var list = raw(node.getAttribute("list") || "", scope) || [];
      var as = node.getAttribute("as") || "item";
      for (var i = 0; i < list.length; i++) {
        var s = Object.create(scope); s[as] = list[i]; s.$index = i;
        eachChild(node, s, inst, out);
      }
      return;
    }
    if (tag === "sc-if") { if (raw(node.getAttribute("value") || "", scope)) eachChild(node, scope, inst, out); return; }
    if (tag === "dc-import") { buildImport(node, scope, inst, out); return; }
    if (tag === "x-import") return;

    var el = node.namespaceURI && node.namespaceURI !== "http://www.w3.org/1999/xhtml"
      ? document.createElementNS(node.namespaceURI, node.tagName)
      : document.createElement(tag);
    var attrs = node.attributes;
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (name.indexOf("hint-") === 0) continue;
      if (EVENTS[name]) {
        var fn = raw(val, scope);
        if (typeof fn === "function") { el.__h = el.__h || {}; el.__h[EVENTS[name]] = fn; }
        continue;
      }
      var v = raw(val, scope);
      if (BOOL[name]) { if (v === true || v === "" || (v && v !== "false")) el.setAttribute(name, ""); continue; }
      if (v === false && name.indexOf("aria-") !== 0) continue;
      if (v == null) continue;
      if (name === "value" && (tag === "input" || tag === "textarea")) el.__v = String(v);
      el.setAttribute(name, String(v));
    }
    eachChild(node, scope, inst, el);
    out.appendChild(el);
  }
  function eachChild(node, scope, inst, out) { var k = node.childNodes; for (var i = 0; i < k.length; i++) build(k[i], scope, inst, out); }

  function buildImport(node, scope, inst, out) {
    var name = node.getAttribute("name");
    var file = parseFile(name + ".dc.html");
    if (!file) return;
    applyHelmet(file);
    var props = {};
    Array.prototype.forEach.call(node.attributes, function (a) {
      if (a.name === "name" || a.name.indexOf("hint-") === 0) return;
      props[a.name.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); })] = raw(a.value, scope);
    });
    var key = name + "#" + (inst.seen++);
    var child = inst.children[key];
    if (!child) { child = inst.children[key] = new Instance(file, props, null); child.parent = inst; }
    else child.logic.props = Object.assign({}, file.defaults, props);
    var wrap = document.createElement("div");
    wrap.style.display = "contents";
    wrap.setAttribute("data-dc", name);
    wrap.appendChild(child.build());
    out.appendChild(wrap);
  }

  // ---- morph: patch the live DOM to match the new tree ------------------------------
  function morphChildren(parent, frag) {
    var olds = Array.prototype.slice.call(parent.childNodes);
    var news = Array.prototype.slice.call(frag.childNodes);
    for (var i = 0; i < news.length; i++) {
      if (i < olds.length) morph(olds[i], news[i]);
      else parent.appendChild(news[i]);
    }
    for (var j = news.length; j < olds.length; j++) parent.removeChild(olds[j]);
  }
  function morph(old, neu) {
    if (old.nodeType !== neu.nodeType || old.nodeName !== neu.nodeName || old.namespaceURI !== neu.namespaceURI) {
      old.parentNode.replaceChild(neu, old); return;
    }
    if (old.nodeType === 3) { if (old.nodeValue !== neu.nodeValue) old.nodeValue = neu.nodeValue; return; }
    var oa = Array.prototype.slice.call(old.attributes);
    for (var i = 0; i < oa.length; i++) if (!neu.hasAttribute(oa[i].name)) old.removeAttribute(oa[i].name);
    var na = neu.attributes;
    for (var k = 0; k < na.length; k++) if (old.getAttribute(na[k].name) !== na[k].value) old.setAttribute(na[k].name, na[k].value);
    old.__h = neu.__h;
    if (neu.__v !== undefined && old.value !== neu.__v) old.value = neu.__v;
    var src = document.createDocumentFragment();
    while (neu.firstChild) src.appendChild(neu.firstChild);
    morphChildren(old, src);
  }

  // ---- events: one delegated listener per type, React-style bubbling --------------------
  function delegate(type) {
    document.addEventListener(type, function (e) {
      var n = e.target;
      while (n && n !== document) {
        if (n.__h && n.__h[type]) { try { n.__h[type](e); } catch (err) { console.error(err); } }
        n = n.parentNode;
      }
    }, type === "submit");
  }
  ["click", "input", "keydown", "submit"].forEach(delegate);

  // ---- prototype keyboard (browser build only) ---------------------------------------
  // Boards may not register page-wide key handlers (the canvas forbids it), so the shortcuts the
  // design promises live here: ⌘K or / search, ? shortcuts, Z zen, T light/dark/system, G then a letter to jump, Esc back.
  var JUMP = { h: "Main", w: "Writing", s: "Series", k: "Wiki", g: "Graph", d: "Discover", l: "Library", a: "Analytics", e: "Editor", i: "Index" };
  var pendingG = 0;
  function typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  function go(name) { location.href = name + ".dc.html"; }
  function deviceLook() { return matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
  function applyStoredTheme() {
    try { var m = localStorage.getItem("folio-mode"); if (m) document.documentElement.dataset.theme = m === "system" ? deviceLook() : m; } catch (e) { /* no storage: dark */ }
  }
  applyStoredTheme();
  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); go("Search"); return; }
    if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
      if (e.key === "Escape" && /Search|Shortcuts/.test(location.pathname)) history.back();
      return;
    }
    if (pendingG && Date.now() - pendingG < 1200) {
      pendingG = 0;
      if (JUMP[e.key]) { e.preventDefault(); go(JUMP[e.key]); }
      return;
    }
    if (e.key === "g") { pendingG = Date.now(); return; }
    if (e.key === "/") { e.preventDefault(); go("Search"); }
    else if (e.key === "?") { go("Shortcuts"); }
    else if (e.key === "z" || e.key === "Z") { go("Zen"); }
    else if (e.key === "t" || e.key === "T") {
      var mode = "dark";
      try { mode = localStorage.getItem("folio-mode") || mode; } catch (err) { /* this page only */ }
      var device = deviceLook(), other = device === "light" ? "dark" : "light";
      var next = mode === "system" ? other : mode === other ? device : "system";
      document.documentElement.dataset.theme = next === "system" ? device : next;
      try { localStorage.setItem("folio-mode", next); } catch (err) { /* this page only */ }
      document.dispatchEvent(new CustomEvent("folio-mode", { detail: next }));
    }
    else if (e.key === "Escape" && /Search|Shortcuts|Zen/.test(location.pathname)) history.back();
  });

  // ---- boot ------------------------------------------------------------------------
  function boot() {
    var page = fromDoc(document, location.pathname.split("/").pop() || "page");
    page.name = "__page";
    applyHelmet(page);
    var host = document.createElement("div");
    host.id = "dc-root";
    host.style.display = "contents";
    document.body.appendChild(host);
    var inst = new Instance(page, {}, host);
    inst.render();
  }
  function start() {
    if (window.DC_FILES) return boot();
    var s = document.createElement("script");
    s.src = "dc-files.js";
    s.onload = boot;
    s.onerror = function () { console.warn("[dc] dc-files.js not found; imports will be empty"); window.DC_FILES = {}; boot(); };
    document.head.appendChild(s);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
