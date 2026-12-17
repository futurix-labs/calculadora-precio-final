/*! © 2026 Futurix Labs — Todos los derechos reservados. Prohibida su copia o uso sin autorización. */
/*
 * Calculadora de Precios — lógica de la aplicación
 * ------------------------------------------------------------
 * Fórmula: precio = costo por unidad ÷ (1 − ganancia)
 *  - Costo por unidad = valor total del renglón ÷ unidades
 *  - Todo se calcula a dos decimales (igual a lo que se muestra)
 *  - Redondeo hacia arriba a $50 / $100 o sin redondear
 *
 * Módulos (en este archivo):
 *  - Utilidades: lectura de números en formato colombiano, formato de moneda
 *  - Validación: errores (bloquean) y advertencias (piden confirmar)
 *  - Historial: último costo por producto, alerta de subida de precio
 *  - Lista: precios guardados, búsqueda, copiar para WhatsApp
 *  - Respaldo: exportar / importar datos entre dispositivos
 *  - PWA: registro del service worker para funcionar sin internet
 *
 * Datos: se guardan en localStorage de cada dispositivo
 *  (cp_items, cp_hist, cp_pct, cp_rnd, cp_cpct).
 */
"use strict";
(function () {
  const $ = (id) => document.getElementById(id);
  const PCTS = [
    [10, "Básicos"],
    [13, ""],
    [15, ""],
    [16, ""],
    [20, "Aseo"],
    [25, "Mecato"],
  ];
  const RNDS = [50, 100, 0];
  const st = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    },
  };
  let pct = st.get("cp_pct", 16),
    rnd = st.get("cp_rnd", 50),
    items = st.get("cp_items", []),
    hist = st.get("cp_hist", {}),
    okKey = "",
    cur = null;
  const money = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const m2 = (n) =>
    "$" + n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n2 = (n) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });
  const p1 = (n) => n.toFixed(1).replace(".", ",") + " %";
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const key = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const today = () => {
    const d = new Date();
    return d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear();
  };
  function num(s) {
    s = String(s || "")
      .trim()
      .replace(/[\s$]/g, "");
    if (!s) return NaN;
    const lc = s.lastIndexOf(","),
      ld = s.lastIndexOf(".");
    if (lc > -1 && ld > -1) {
      if (lc > ld) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else {
      const sep = lc > -1 ? "," : ld > -1 ? "." : "";
      if (sep) {
        const p = s.split(sep);
        if (p.length > 2 || p[p.length - 1].length === 3) s = p.join("");
        else s = p.join(".");
      }
    }
    return Number(s);
  }
  const clean = (s) => /^\s*\$?\s*[\d.,\s]+\s*$/.test(s);
  const MUL = /^\s*(\d+)\s*[x×X*]\s*(\d+)\s*$/;
  function units(s) {
    const m = String(s).match(MUL);
    return m ? { u: +m[1] * +m[2], mul: true, a: +m[1], b: +m[2] } : { u: num(s), mul: false };
  }
  function chips(el, vals, on) {
    el.innerHTML = vals.map((v) => v.html).join("");
    el.onclick = (e) => {
      const b = e.target.closest(".chip");
      if (b) on(+b.dataset.v);
    };
  }
  function drawP() {
    chips(
      $("pcts"),
      PCTS.map(([v, t]) => ({
        html: `<button class="chip" data-v="${v}" aria-pressed="${v === pct}">${v} %${t ? "<small>" + t + "</small>" : ""}</button>`,
      })),
      (v) => {
        pct = v;
        st.set("cp_pct", pct);
        drawP();
        calc();
      },
    );
    const i = document.createElement("input");
    i.id = "pc";
    i.className = "pct";
    i.inputMode = "decimal";
    i.placeholder = "Otro";
    i.setAttribute("aria-label", "Otro porcentaje");
    if (!PCTS.some((p) => p[0] === pct)) i.value = n2(pct);
    i.oninput = () => {
      const v = num(i.value);
      if (v > 0 && v <= 60) {
        pct = v;
        st.set("cp_pct", pct);
        [...$("pcts").querySelectorAll(".chip")].forEach((c) =>
          c.setAttribute("aria-pressed", "false"),
        );
      }
      calc();
    };
    $("pcts").appendChild(i);
  }
  function drawR() {
    chips(
      $("rnds"),
      RNDS.map((v) => ({
        html: `<button class="chip" data-v="${v}" aria-pressed="${v === rnd}">${v ? "$" + v : "Sin redondear"}</button>`,
      })),
      (v) => {
        rnd = v;
        st.set("cp_rnd", rnd);
        drawR();
        calc();
      },
    );
  }
  function drawDL() {
    $("dl").innerHTML = Object.values(hist)
      .map((h) => `<option value="${esc(h.n)}">`)
      .join("");
  }
  function showPrev() {
    const h = hist[key($("nom").value)];
    const p = $("prev");
    if (!h) {
      p.hidden = true;
      return;
    }
    p.hidden = false;
    p.textContent = `La última vez (${h.d}): costaba ${money(h.c)}, se vendió a ${money(h.pv)} con ${n2(h.p)} %.`;
  }
  function state(kind, title, text) {
    const t = $("tag");
    t.classList.remove("empty", "bad", "warn");
    if (kind) t.classList.add(kind);
    $("tl").textContent = title;
    $("al").textContent = text || "";
  }
  function mark(id, bad) {
    $(id).classList.toggle("bad", bad);
  }
  const auto = { gon: true, paq: true };
  function autofill(h, U) {
    if (auto.gon) {
      $("gon").value = h && h.pv ? String(h.pv) : "";
      $("gh").textContent = h && h.pv ? "Auto: el precio de la última vez" : "";
    }
    if (auto.paq) {
      const v = h && h.pk ? h.pk.n : U.mul && U.b >= 2 ? U.b : "";
      $("paq").value = v ? String(v) : "";
      $("ph").textContent = v
        ? h && h.pk
          ? "Auto: el paquete de la última vez"
          : "Auto: unidades por caja"
        : "";
    }
    if ($("gon").value || $("paq").value) $("optd").open = true;
  }
  ["gon", "paq"].forEach((id) =>
    $(id).addEventListener("input", () => {
      auto[id] = false;
      $(id === "gon" ? "gh" : "ph").textContent = "";
    }),
  );
  function calc() {
    const ts = $("tot").value,
      us = $("und").value,
      name = $("nom").value.trim(),
      h = hist[key(name)];
    const U = units(us);
    autofill(h, U);
    const t = num(ts),
      u = U.u,
      gs = $("gon").value,
      ps = $("paq").value,
      g0 = num(gs),
      pq = num(ps);
    cur = null;
    $("gin").className = "info";
    $("pkc").hidden = true;
    mark("gon", false);
    mark("paq", false);
    $("uh").textContent =
      U.mul && u > 0 ? `= ${n2(u)} unidades (${U.a} × ${U.b})` : "Cajas: escriba 4x12";
    $("save").disabled = true;
    $("chk").hidden = true;
    $("info").className = "info";
    mark("tot", false);
    mark("und", false);
    const errs = [];
    if (ts.trim() && !clean(ts)) {
      errs.push("El total tiene letras o símbolos. Escriba solo números.");
      mark("tot", true);
    } else if (ts.trim() && !(t > 0)) {
      errs.push("El total tiene que ser mayor a cero.");
      mark("tot", true);
    }
    if (us.trim() && !U.mul && !clean(us)) {
      errs.push("Las unidades tienen letras o símbolos. Escriba solo números.");
      mark("und", true);
    } else if (us.trim() && !(u > 0)) {
      errs.push("Las unidades tienen que ser mayores a cero.");
      mark("und", true);
    } else if (us.trim() && !Number.isInteger(u)) {
      errs.push(
        "Las unidades van sin decimales (ej: 48). Use la columna Total unidades de la factura.",
      );
      mark("und", true);
    }
    if (gs.trim() && (!clean(gs) || !(g0 > 0))) {
      errs.push("El precio de góndola tiene un error. Escriba solo números o déjelo vacío.");
      mark("gon", true);
    }
    if (ps.trim() && (!clean(ps) || !Number.isInteger(pq) || pq < 2)) {
      errs.push("Und por paquete debe ser un número entero de 2 o más, o déjelo vacío.");
      mark("paq", true);
    }
    if (!(pct > 0 && pct <= 60)) errs.push("El porcentaje de ganancia debe estar entre 1 y 60 %.");
    if (errs.length) {
      $("pv").textContent = "Error";
      state("bad", "Revise los números", errs.join(" "));
      return;
    }
    if (!(t > 0 && u > 0)) {
      $("pv").textContent = "$0";
      ["cu", "px", "gu", "gr"].forEach((k) => ($(k).textContent = "—"));
      state("empty", "Precio de venta · " + n2(pct) + " %");
      return;
    }
    const r2 = (x) => Math.round(x * 100) / 100;
    const c = r2(t / u),
      d = 1 - pct / 100,
      px = r2(c / d),
      pv = rnd ? Math.ceil(px / rnd) * rnd : Math.round(px),
      g = r2(pv - c),
      r = (g / pv) * 100;
    const warns = [];
    if (c < 100) {
      warns.push(
        `Cada unidad da ${m2(c)}, eso es muy bajo. ¿Puso unidades de más o le faltó un número al total?`,
      );
      mark("und", true);
    }
    if (c > 500000) {
      warns.push(
        `Cada unidad da ${money(c)}, eso es muy alto. ¿Se le pegaron los decimales al total? (ej: 29923667 en vez de 299236,67)`,
      );
      mark("tot", true);
    }
    if (u > 2000) {
      warns.push(
        `${n2(u)} unidades es mucho para un solo renglón. Revise la columna Total unidades.`,
      );
      mark("und", true);
    }
    if (h) {
      const ch = (c / h.c - 1) * 100;
      if (Math.abs(ch) > 30)
        warns.push(
          `La última vez este producto costaba ${money(h.c)} y ahora da ${money(c)} (${ch > 0 ? "+" : ""}${p1(ch)}). Es un cambio muy grande.`,
        );
    }
    const k = [ts, us, key(name)].join("|");
    const rd = (x) => (rnd ? Math.ceil(x / rnd) * rnd : Math.round(x));
    if (warns.length && okKey !== k) {
      $("pv").textContent = "¿Seguro?";
      state("warn", "Revise antes de seguir", warns.join(" "));
      $("yes").onclick = () => {
        okKey = k;
        calc();
      };
      return;
    }
    cur = {
      n: name || "Producto",
      c,
      pv,
      r,
      p: pct,
    };
    $("save").disabled = false;
    state("", (name || "Precio de venta") + " · " + n2(pct) + " %");
    $("pv").textContent = money(pv);
    $("cu").textContent = m2(c);
    $("px").textContent = m2(px);
    $("gu").textContent = m2(g);
    $("gr").textContent = p1(r);
    if (pq >= 2 && Number.isInteger(pq)) {
      const pp = rd((c * pq) / d);
      $("pkc").hidden = false;
      $("pkn").textContent = "Paquete de " + pq;
      $("pk").textContent = money(pp);
      cur.pk = { n: pq, v: pp };
    }
    if (g0 > 0) {
      const gi = $("gin"),
        rr = ((g0 - c) / g0) * 100;
      if (g0 <= c) {
        gi.className = "info lose";
        gi.textContent = `⛔ Con ${money(g0)} está perdiendo plata: cada uno cuesta ${money(c)}. Póngalo a ${money(pv)}.`;
      } else if (rr < pct - 0.05) {
        gi.className = "info up";
        gi.textContent = `Con el precio actual (${money(g0)}) gana solo ${p1(rr)}. Súbalo a ${money(pv)}.`;
      } else {
        gi.className = "info down";
        gi.textContent = `✔ El precio actual (${money(g0)}) está bien: gana ${p1(rr)}.`;
      }
    }
    if (h) {
      const ch = (c / h.c - 1) * 100;
      if (Math.abs(ch) >= 0.5) {
        const i = $("info");
        i.className = "info " + (ch > 0 ? "up" : "down");
        i.textContent =
          ch > 0
            ? `⚠ El proveedor lo subió ${p1(ch)}: antes ${money(h.c)}, ahora ${money(c)}. Antes lo vendían a ${money(h.pv)}.`
            : `El costo bajó ${p1(-ch)}: antes ${money(h.c)}, ahora ${money(c)}.`;
      }
    }
    $("chk").hidden = false;
    const ok = r >= pct - 0.005;
    $("chs").textContent = (ok ? "✔ " : "") + "Ver la operación · gana " + p1(r);
    $("ops").innerHTML = [
      ["1. Costo por unidad", `${m2(t)} ÷ ${n2(u)} und`, m2(c)],
      ["2. Precio con " + n2(pct) + " %", `${m2(c)} ÷ ${n2(d)}`, m2(px)],
      [
        "3. " + (rnd ? "Redondeado a $" + rnd : "Sin redondear"),
        rnd ? "hacia arriba" : "al peso",
        money(pv),
      ],
      ["4. Ganancia", `${money(pv)} − ${m2(c)}`, m2(g)],
      ["5. Comprobación", `${m2(g)} ÷ ${money(pv)} × 100`, r.toFixed(2).replace(".", ",") + " %"],
    ]
      .map(
        (o) =>
          `<div class="op"><div class="ok">${o[0]}</div><div class="oe">${o[1]}</div><div class="or">= ${o[2]}</div></div>`,
      )
      .join("");
    $("okm").textContent = ok
      ? `✔ Correcto: gana ${p1(r)}, igual o más del ${n2(pct)} % que pidió.`
      : `Ojo: sin redondear hacia arriba la ganancia queda en ${r.toFixed(2).replace(".", ",")} %.`;
  }
  function drawL() {
    const q = key($("q").value),
      L = $("list");
    $("cnt").textContent = items.length
      ? items.length + (items.length === 1 ? " producto" : " productos")
      : "";
    const rows = items.map((it, i) => [it, i]).filter(([it]) => !q || key(it.n).includes(q));
    L.innerHTML = rows.length
      ? rows
          .map(
            ([it, i]) =>
              `<li class="it"><div><div class="inn">${esc(it.n)}</div><div class="im">${esc(it.d || "")}${it.prov ? " · " + esc(it.prov) : ""}${it.pk ? " · paq " + it.pk.n + ": " + money(it.pk.v) : ""} · costo ${money(it.c)} · gana ${p1(it.r)}</div></div><div class="ip">${money(it.pv)}</div><button class="x" data-i="${i}" aria-label="Quitar">×</button></li>`,
          )
          .join("")
      : `<li class="none">${items.length ? "No hay productos con ese nombre." : "Todavía no hay precios guardados."}</li>`;
  }
  $("list").onclick = (e) => {
    const b = e.target.closest(".x");
    if (!b) return;
    items.splice(+b.dataset.i, 1);
    st.set("cp_items", items);
    drawL();
  };
  $("q").oninput = drawL;
  ["tot", "und", "gon", "paq"].forEach((id) => $(id).addEventListener("input", calc));
  const ORD = ["nom", "tot", "und"];
  ORD.concat(["gon", "paq"]).forEach((id) =>
    $(id).addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const i = ORD.indexOf(id);
      if (i > -1 && i < ORD.length - 1) {
        $(ORD[i + 1]).focus();
        return;
      }
      if (!$("save").disabled) $("save").click();
      else say("Revise los datos antes de guardar.");
    }),
  );
  $("nom").addEventListener("input", () => {
    const h = hist[key($("nom").value)];
    if (h && h.p !== pct) {
      pct = h.p;
      st.set("cp_pct", pct);
      drawP();
    }
    showPrev();
    calc();
  });
  $("save").onclick = () => {
    if (!cur) return;
    if (!$("nom").value.trim()) {
      say("Escriba el nombre del producto para guardarlo.");
      $("nom").focus();
      return;
    }
    const it = { ...cur, d: today(), ts: Date.now() };
    items.unshift(it);
    st.set("cp_items", items);
    hist[key(it.n)] = {
      n: it.n,
      c: it.c,
      pv: it.pv,
      p: it.p,
      d: it.d,
      ts: it.ts,
      pk: it.pk || null,
    };
    st.set("cp_hist", hist);
    drawL();
    drawDL();
    say("Guardado: " + it.n + " a " + money(it.pv));
    ["nom", "tot", "und", "gon", "paq"].forEach((id) => ($(id).value = ""));
    auto.gon = auto.paq = true;
    okKey = "";
    showPrev();
    calc();
    $("nom").focus();
  };
  $("clr").onclick = () => {
    ["nom", "tot", "und", "gon", "paq"].forEach((id) => ($(id).value = ""));
    auto.gon = auto.paq = true;
    okKey = "";
    showPrev();
    calc();
    $("nom").focus();
  };
  let wipeArm = 0;
  $("wipe").onclick = () => {
    if (!items.length) return;
    if (Date.now() - wipeArm > 3000) {
      wipeArm = Date.now();
      say("Toque otra vez para borrar la lista. Los costos anteriores se siguen recordando.");
      return;
    }
    items = [];
    st.set("cp_items", items);
    drawL();
    say("Lista borrada.");
  };
  $("copy").onclick = async () => {
    if (!items.length) {
      say("La lista está vacía.");
      return;
    }
    const txt =
      "Precios " +
      today() +
      "\n" +
      items
        .map(
          (it) =>
            `• ${it.n}: ${money(it.pv)}${it.pk ? ` (paquete x${it.pk.n}: ${money(it.pk.v)})` : ""}${it.prov ? ` — ${it.prov}` : ""}`,
        )
        .join("\n");
    try {
      await navigator.clipboard.writeText(txt);
      say("Lista copiada. Péguela en WhatsApp.");
    } catch (e) {
      say("No se pudo copiar automáticamente.");
    }
  };
  $("bkc").onclick = async () => {
    const txt = "CALCPRECIOS1:" + JSON.stringify({ items, hist });
    $("bk").value = txt;
    try {
      await navigator.clipboard.writeText(txt);
      say("Respaldo copiado. Mándelo por WhatsApp al otro celular.");
    } catch (e) {
      $("bk").select();
      say("Copie el texto del cuadro manualmente.");
    }
  };
  $("bkl").onclick = () => {
    let s = $("bk").value.trim();
    if (!s) {
      say("Pegue primero el respaldo en el cuadro.");
      return;
    }
    try {
      if (!s.startsWith("CALCPRECIOS1:")) throw 0;
      const o = JSON.parse(s.slice(13));
      if (!o || !Array.isArray(o.items) || typeof o.hist !== "object") throw 0;
      let nh = 0,
        ni = 0;
      for (const [k, v] of Object.entries(o.hist)) {
        if (!v || typeof v.c !== "number") continue;
        if (!hist[k] || (v.ts || 0) > (hist[k].ts || 0)) {
          hist[k] = v;
          nh++;
        }
      }
      const seen = new Set(items.map((i) => i.n + "|" + (i.ts || i.d)));
      for (const it of o.items) {
        if (!it || typeof it.pv !== "number") continue;
        const id = it.n + "|" + (it.ts || it.d);
        if (!seen.has(id)) {
          items.push(it);
          seen.add(id);
          ni++;
        }
      }
      items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      st.set("cp_items", items);
      st.set("cp_hist", hist);
      drawL();
      drawDL();
      $("bk").value = "";
      say(`Respaldo cargado: ${ni} precios y ${nh} productos nuevos.`);
    } catch (e) {
      say("Ese texto no es un respaldo válido. Cópielo completo.");
    }
  };
  let tm;
  function say(t) {
    $("msg").textContent = t;
    clearTimeout(tm);
    tm = setTimeout(() => ($("msg").textContent = ""), 5000);
  }
  drawP();
  drawR();
  drawDL();
  drawL();
  showPrev();
  calc();
  /* ------------------------------------------------------------
   * Cambio de precio: costo anterior vs. costo nuevo
   * Usa la misma fórmula (÷ (1 − ganancia)) y el redondeo de arriba.
   * ------------------------------------------------------------ */
  let cpct = st.get("cp_cpct", 15);
  const cAuto = { ca: true, cn: true, pa: true, pct: true };
  const fmtIn = (x) =>
    x.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const roundUp = (x) => (rnd ? Math.ceil(x / rnd) * rnd : Math.round(x));
  const r2c = (x) => Math.round(x * 100) / 100;

  function drawCP() {
    const el = $("cpcts");
    el.innerHTML = PCTS.map(
      ([v, t]) =>
        `<button class="chip" data-v="${v}" aria-pressed="${v === cpct}">${v} %${t ? "<small>" + t + "</small>" : ""}</button>`,
    ).join("");
    el.onclick = (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      cpct = +b.dataset.v;
      cAuto.pct = false;
      st.set("cp_cpct", cpct);
      drawCP();
      cmp();
    };
  }

  function cmpAutofill() {
    const h = hist[key($("nom").value)];
    if (cAuto.pct && h && h.p && h.p !== cpct) {
      cpct = h.p; // usa la misma ganancia que ese producto tenía guardada
      drawCP();
    }
    if (cAuto.ca) {
      $("ca").value = h && h.c ? fmtIn(h.c) : "";
      $("cah").textContent = h && h.c ? "Auto: el costo guardado la última vez" : "";
    }
    if (cAuto.pa) {
      $("pa").value = h && h.pv ? n2(h.pv) : "";
      $("pah").textContent =
        h && h.pv
          ? "Auto: el precio al que lo vendía la última vez"
          : "Para seguir ganando lo mismo que ya gana con ese producto.";
    }
    if (cAuto.cn) {
      $("cn").value = cur && h ? fmtIn(cur.c) : "";
      $("cnh").textContent = cur && h ? "Auto: el costo calculado arriba" : "";
    }
  }

  function cmp() {
    const sa = $("ca").value,
      sn = $("cn").value,
      sp = $("pa").value,
      pAct = num(sp),
      okP = pAct > 0 && clean(sp),
      a = num(sa),
      n = num(sn),
      box = $("cres");
    mark("ca", !!sa.trim() && (!clean(sa) || !(a > 0)));
    mark("cn", !!sn.trim() && (!clean(sn) || !(n > 0)));
    mark("pa", !!sp.trim() && !okP);
    const ck = $("ck");
    ck.hidden = true;
    ck.className = "cv keep";
    const okA = a > 0 && clean(sa),
      okN = n > 0 && clean(sn);
    if (!okA && !okN) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    // Con un solo precio: hace la operación de ese precio.
    if (okA !== okN) {
      const c = okA ? a : n,
        d1 = 1 - cpct / 100,
        ex = r2c(c / d1),
        pv = roundUp(ex),
        g = r2c(pv - c);
      $("cb1").hidden = true;
      $("cb2").hidden = true;
      const v1 = $("cv");
      v1.className = "cv same";
      v1.textContent = `Con ${n2(cpct)} % de ganancia, el producto de ${money(c)} se vende a ${money(pv)}.`;
      $("cpn").textContent = money(pv);
      $("cpnd").textContent =
        `${m2(c)} ÷ ${n2(d1)} = ${m2(ex)} · gana ${m2(g)} (${p1((g / pv) * 100)})`;
      $("cpn").previousElementSibling.textContent = "Precio de venta";
      if (okP) {
        const mAct = (pAct - c) / pAct;
        ck.hidden = false;
        if (mAct <= 0) {
          ck.className = "cv keep alert";
          ck.textContent = `⛔ Con el precio actual (${money(pAct)}) está perdiendo plata: cuesta ${money(c)}.`;
        } else if (pv < pAct) {
          ck.className = "cv keep alert";
          ck.textContent = `Ojo: con ${n2(cpct)} % quedaría en ${money(pv)}, más barato que el precio actual (${money(pAct)}). Con el precio actual gana ${p1(mAct * 100)}.`;
        } else {
          ck.textContent = `Con el precio actual (${money(pAct)}) gana ${p1(mAct * 100)}.`;
        }
      }
      return;
    }
    $("cb1").hidden = false;
    $("cb2").hidden = false;
    $("cpn").previousElementSibling.textContent = "Precio de venta ahora";
    const d = 1 - cpct / 100,
      pa = roundUp(r2c(a / d)),
      pn = roundUp(r2c(n / d)),
      dc = r2c(n - a),
      pc = (dc / a) * 100,
      dp = pn - pa;
    const v = $("cv");
    if (Math.abs(dc) < 0.005) {
      v.className = "cv same";
      v.textContent = `El costo es el mismo. Deje el precio en ${money(pn)}.`;
    } else if (dc > 0) {
      v.className = "cv up";
      v.textContent = `⬆ El producto subió ${money(dc)} (${p1(pc)}). Suba el precio de ${money(pa)} a ${money(pn)}.`;
    } else {
      v.className = "cv down";
      v.textContent = `⬇ El producto bajó ${money(-dc)} (${p1(-pc)}). Puede dejarlo en ${money(pa)} y ganar más, o bajarlo a ${money(pn)}.`;
    }
    $("cc").textContent = `${money(a)} → ${money(n)}`;
    $("ccd").textContent = `${dc > 0 ? "+" : ""}${m2(dc)} (${dc > 0 ? "+" : ""}${p1(pc)})`;
    $("cpa").textContent = money(pa);
    $("cpad").textContent = `${m2(a)} ÷ ${n2(d)} = ${m2(r2c(a / d))}`;
    $("cpn").textContent = money(pn);
    $("cpnd").textContent =
      `${m2(n)} ÷ ${n2(d)} = ${m2(r2c(n / d))} · ${dp >= 0 ? "+" : ""}${money(dp)}`;
    // Precio de venta actual: mantener la ganancia que ya tenía el producto.
    if (okP) {
      const m = (pAct - a) / pAct;
      ck.hidden = false;
      $("cpa").textContent = money(pAct);
      $("cpad").textContent =
        m > 0 ? `Lo que cobra hoy · ganaba ${p1(m * 100)}` : "Lo que cobra hoy";
      if (m <= 0) {
        ck.className = "cv keep alert";
        ck.textContent = `⛔ Antes lo vendía a ${money(pAct)} y le costaba ${money(a)}: estaba perdiendo plata. Con ${n2(cpct)} % póngalo a ${money(pn)}.`;
      } else {
        const dm = r2c(1 - m),
          ex = r2c(n / dm),
          keep = roundUp(ex);
        const dir = dc > 0 ? "⬆ Subió" : dc < 0 ? "⬇ Bajó" : "Sigue igual";
        v.textContent =
          `${dir}${dc ? " " + money(Math.abs(dc)) + " (" + p1(Math.abs(pc)) + ")" : ""}. ` +
          `Para seguir ganando ${p1(m * 100)}, póngalo a ${money(keep)}.`;
        $("cpn").textContent = money(keep);
        $("cpnd").textContent = `${m2(n)} ÷ ${n2(dm)} = ${m2(ex)} · sigue ganando ${p1(m * 100)}`;
        if (pn < pAct) {
          ck.className = "cv keep alert";
          ck.textContent = `Ojo: si le pone ${n2(cpct)} % le daría ${money(pn)}, más barato que lo que cobra hoy (${money(pAct)}). No le conviene.`;
        } else {
          ck.textContent = `Si prefiere ganar ${n2(cpct)} %, el precio sería ${money(pn)}.`;
        }
      }
    }
  }

  ["ca", "cn", "pa"].forEach((id) =>
    $(id).addEventListener("input", () => {
      cAuto[id] = false;
      $(id + "h").textContent = "";
      cmp();
    }),
  );
  // Se actualiza cuando cambian los datos de arriba (producto, costo o redondeo).
  ["input", "click"].forEach((ev) =>
    document.addEventListener(ev, (e) => {
      if (e.target.closest && e.target.closest(".cmp")) return;
      setTimeout(() => {
        cmpAutofill();
        cmp();
      }, 0);
    }),
  );
  drawCP();
  cmp();
})();
try {
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol))
    navigator.serviceWorker.register("sw.js").catch(() => {});
} catch (e) {}
