const sb = SUPABASE_URL && SUPABASE_ANON_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } }) : null;
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const base = location.origin + location.pathname;
const plural = { Album: "Albums", EP: "EPs", Single: "Singles", Song: "Songs", Feature: "Features" };

async function published() {
  if (!sb) return [];
  const { data, error } = await sb.from("reviews").select("*").eq("status", "published").order("published_at", { ascending: false });
  if (error) throw error;
  return data;
}
const art = (r) => r.artwork_url ? `<img class="art" src="${esc(r.artwork_url)}" alt="Artwork for ${esc(r.title)} by ${esc(r.artist)}">` : `<div class="art">KAVO</div>`;
const meta = (r) => `<small class="meta"><b>${plural[r.category]}</b><span>${esc(r.genre)}</span><span>${new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></small>`;
const icon = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${d}</svg>`;
const verdicts = ["Flop", "Patchy", "Solid", "Stellar", "Flawless"];
const score = (r) => {
  if (r.rating == null && !r.verdict) return "";
  const n = r.verdict || Math.min(5, Math.max(1, Math.round(r.rating)));
  return `<span class="score">${r.rating == null ? "" : `<strong>${Number(r.rating).toFixed(1)}/5</strong>`}${[1, 2, 3, 4, 5].map((i) => `<i class="disc${i <= n ? " on" : ""}"></i>`).join("")}<b>${verdicts[n - 1]}</b></span>`;
};
// Rich text: only bold, italic, links and line breaks survive
const clean = (node) => [...node.childNodes].map((n) => {
  if (n.nodeType === 3) return esc(n.textContent);
  if (n.nodeType !== 1 || ["SCRIPT", "STYLE"].includes(n.tagName)) return "";
  const inner = clean(n), tag = n.tagName, href = n.getAttribute("href") || "";
  if (tag === "BR") return "<br>";
  if (tag === "B" || tag === "STRONG") return `<b>${inner}</b>`;
  if (tag === "I" || tag === "EM") return `<i>${inner}</i>`;
  if (tag === "A" && /^https?:\/\//i.test(href)) return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  return tag === "DIV" || tag === "P" ? `<div>${inner || "<br>"}</div>` : inner;
}).join("");
const MARK = "<!--rich-->";
const rich = (s = "") => s.startsWith(MARK) ? clean(new DOMParser().parseFromString(s, "text/html").body) : esc(s).replace(/\n/g, "<br>");
const card = (r) => `<a class="card" href="#review/${esc(r.slug)}"><span class="cover">${art(r)}<b>See Full Review</b></span><h3>${esc(r.title)}</h3><div class="muted">${esc(r.artist)}</div></a>`;
const types = [["Album", "Albums"], ["Single", "Singles"], ["Song", "Songs"], ["EP", "EPs"]];
const collections = async (kind) => sb ? ok(await sb.from("collections").select("*").eq("kind", kind).order("created_at", { ascending: false })) : [];
const pickFrom = (c, list) => c.kind === "artist" && !c.review_ids.length ? list.filter((r) => r.artist.toLowerCase() === c.title.toLowerCase()) : c.review_ids.map((id) => list.find((r) => r.id === id)).filter(Boolean);
const ABOUT = "KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. It features thoughtful reviews of albums, EPs, and singles, offering honest opinions, musical insights, and discoveries.";
const aboutText = async () => (sb && ok(await sb.from("site_text").select("content").eq("key", "about").maybeSingle())?.content) || ABOUT;
const writer = (id, label) => `<div class="wide writer"><div class="tools"><button type="button" data-cmd="bold"><b>B</b></button><button type="button" data-cmd="italic"><i>I</i></button><button type="button" data-cmd="createLink">Link</button><button type="button" data-cmd="unlink">Remove link</button></div><div id="${id}" class="editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${label}"></div></div>`;
async function shelves(kind, label, only) {
  const list = await published(), all = (await collections(kind)).filter((c) => !only || c.id === only);
  app.innerHTML = all.map((c) => section(`${label} / <span>${esc(c.title)}</span>`, grid(pickFrom(c, list)))).join("") || section(label, `<p class="muted">Nothing here yet.</p>`);
}
const section = (title, body, soft = "", link = "") => `<section class="${soft}"><div class="head"><h2>${title}</h2>${link}</div>${body}</section>`;
const grid = (list) => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="muted">No reviews here yet.</p>`;
const input = (name, label, type = "text", extra = "required") => `<input name="${name}" type="${type}" placeholder="${label}" aria-label="${label}" ${extra}>`;
const options = (list, sel) => list.map((o) => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");
const say = (msg) => { const el = document.getElementById("msg"); if (el) el.textContent = msg; };

function onSubmit(id, fn) {
  document.getElementById(id).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, button = form.querySelector("button:not([type=button])");
    if (!sb) return say("The database isn't connected yet.");
    button.disabled = true; say("Please wait…");
    try { await fn(Object.fromEntries(new FormData(form)), form); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

let tab = "overview";
const pages = {
  async home() {
    const list = await published(), home = (await collections("feature")).filter((c) => c.on_home);
    const about = "KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. It features thoughtful reviews of albums, EPs, and singles, offering honest opinions, musical insights, and discoveries.";
    app.innerHTML = `<p class="lede">${about}</p><p><a class="more" href="#reviews">See Reviews &gt;</a></p>
    ${home.map((c) => `${section(esc(c.title), grid(pickFrom(c, list).slice(0, 4)))}<p><a class="more" href="#features/${c.id}">See Feature &gt;</a></p>`).join("")}
    ${list.length ? section("Latest Reviews", grid(list.slice(0, 4))) : ""}
    <div class="roll" aria-hidden="true">${'<i class="vinyl"></i>'.repeat(3)}</div>
    ${section("How KAVO rates", `<div class="legend">${[1, 2, 3, 4, 5].map((n) => score({ verdict: n })).join("")}</div>`)}
    <div class="ask"><h2>Got a record in mind? Let KAVO hear it.</h2><a class="btn" href="#request">Send a request</a></div>`;
  },
  features(id) { return shelves("feature", "FEATURES", id); },
  picks(id) { return shelves("pick", "BEST PICKS", id); },
  artists(id) { return shelves("artist", "ARTIST", id); },
  async search() {
    const list = await published();
    app.innerHTML = `<form id="find" class="search" role="search">${input("q", "Search by title, artist or genre", "search", "")}<button aria-label="Search">${icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>')}</button></form><div id="results"></div>`;
    const f = document.getElementById("find");
    const draw = () => {
      const q = f.q.value.trim().toLowerCase();
      const found = list.filter((r) => `${r.title} ${r.artist} ${r.genre}`.toLowerCase().includes(q));
      document.getElementById("results").innerHTML = !q ? "" : found.length ? grid(found) : `<p class="muted">No results for “${esc(f.q.value)}”.</p>`;
    };
    f.oninput = draw; f.onsubmit = (e) => { e.preventDefault(); draw(); }; f.q.focus();
  },
  async reviews(cat) {
    const list = await published();
    app.innerHTML = types.filter(([c]) => !cat || c === cat).map(([c, name]) => section(`REVIEWS / <span>${name}</span>`, grid(list.filter((r) => r.category === c)))).join("");
  },
  async review(slug) {
    const r = (await published()).find((x) => x.slug === slug);
    if (!r) return (app.innerHTML = "<h1>Review not found</h1>");
    document.title = `${r.title} by ${r.artist} | KAVO Reviews`;
    app.innerHTML = `<article class="review"><header><h1>${esc(r.title)}</h1><p class="who">${esc(r.artist)}</p><p class="details">${[plural[r.category], esc(r.genre), new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).join(" · ")}</p>${score(r)}</header>
      ${art(r)}<div class="text">${rich(r.review_content)}</div>${r.listening_link ? `<p><a href="${esc(r.listening_link)}" target="_blank" rel="noopener">Listen to this release</a></p>` : ""}</article>`;
  },
  async about() {
    app.innerHTML = `<div class="narrow"><h1>About KAVO</h1><div class="text">${rich(await aboutText())}</div></div>`;
  },
  request() {
    app.innerHTML = `<div class="ask-form"><h2>SEND A REQUEST</h2><form id="f"><label>Title${input("song_title", "Title", "text", "required maxlength=200")}</label><label>Artist${input("artist", "Artist", "text", "required maxlength=200")}</label><label>Classification<select name="classification" required>${options(["Album", "Single", "Song", "EP"])}</select></label><input name="website" hidden tabindex="-1"><button>SUBMIT</button></form><p id="msg" role="status"></p></div>`;
    onSubmit("f", async ({ website, ...v }, form) => {
      if (!website) ok(await sb.from("music_requests").insert(v));
      form.reset(); say("Request received. Thank you!");
    });
  },
  async "kavo-desk"() {
    auth("Admin Login", input("email", "Email", "email") + input("password", "Password", "password"), "Log in", async (v) => {
      ok(await sb.auth.signInWithPassword(v)); location.hash = "admin";
    }, '<p><a href="#forgot">Forgot password?</a></p>');
  },
  forgot() { auth("Forgot password", input("email", "Email", "email"), "Send reset link", async (v) => {
    ok(await sb.auth.resetPasswordForEmail(v.email, { redirectTo: base + "#reset" })); say("Check your email.");
  }); },
  reset() { auth("New password", input("password", "New password", "password", "required minlength=10"), "Save password", async (v) => {
    ok(await sb.auth.updateUser(v)); location.hash = "admin";
  }); },
  async admin() {
    if (!sb || !ok(await sb.rpc("is_admin"))) return (location.hash = "kavo-desk");
    const reviews = ok(await sb.from("reviews").select("*").order("created_at", { ascending: false }));
    const requests = ok(await sb.from("music_requests").select("*").order("created_at", { ascending: false }));
    const drafts = reviews.filter((r) => r.status === "draft").length;
    const published = reviews.length - drafts;
    const sets = ok(await sb.from("collections").select("*").order("created_at", { ascending: false }));
    const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const badge = (t) => `<em class="badge ${t}">${t}</em>`;
    const empty = (t) => `<p class="muted">${t}</p>`;
    const activity = [...reviews.map((r) => [r.updated_at, `Review: ${esc(r.title)}`]), ...requests.map((m) => [m.created_at, `Request: ${esc(m.song_title)}`])].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
    const line = (a, b) => `<div class="row"><span>${a}</span><small class="muted">${b}</small></div>`;
    app.innerHTML = `<aside><a class="logo" href="#home"><img src="assets/logo.png" alt="KAVO"></a>${[["overview", "Overview"], ["reviews", "Reviews"], ["editor", "Write a review"], ["collections", "Collections"], ["about", "About page"], ["requests", "Requests"]].map(([id, t]) => `<button data-tab="${id}">${t}</button>`).join("")}<a href="#home">View site</a><button id="out">Sign out</button></aside>
    <div class="work">
      <section data-panel="overview"><h2>Overview</h2>
        <div class="stats">${[["Published", published], ["Drafts", drafts], ["Requests", requests.length]].map(([t, n]) => `<div class="box"><b>${n}</b>${t}</div>`).join("")}</div>
        <button data-tab="editor">Write a review</button>
        <div class="cols"><div class="box"><h3>Recent activity</h3>${activity.map(([d, t]) => line(t, day(d))).join("") || empty("No activity yet.")}</div>
        <div class="box"><h3>Recently published</h3>${reviews.filter((r) => r.status === "published").slice(0, 6).map((r) => line(esc(r.title), day(r.published_at))).join("") || empty("Nothing published yet.")}</div></div></section>
      <section data-panel="reviews"><h2>Reviews</h2><div class="box">${reviews.map((r) => `<div class="row"><span><b>${esc(r.title)}</b><br><small class="muted">${esc(r.artist)}, ${esc(r.category)}</small></span>${badge(r.status)}<button class="ghost" data-edit="${r.id}">Edit</button><button class="ghost" data-del="${r.id}" data-table="reviews">Delete</button></div>`).join("") || empty("No reviews yet. Write your first one.")}</div></section>
      <section data-panel="editor"><h2 id="heading">New review</h2><form id="f" class="box two">${input("title", "Title")}${input("artist", "Artist")}<select name="category" aria-label="Category">${options(["Album", "Single", "Song", "EP"])}</select>
        ${input("genre", "Genre", "text", "")}${input("rating", "Score (0 to 5, e.g. 4.3)", "number", "min=0 max=5 step=0.1")}<select name="verdict" aria-label="Verdict"><option value="">Auto from score</option>${verdicts.map((v, i) => `<option value="${i + 1}">${"●".repeat(i + 1)}${"○".repeat(4 - i)} ${v}</option>`).join("")}</select>${input("listening_link", "Spotify or YouTube link", "url", "")}
        <label class="wide">Artwork (max 4 MB) <input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label>
        ${writer("editor", "Review")}<textarea name="review_content" hidden></textarea>
        <label><input type="checkbox" name="is_featured" style="width:auto"> Feature on homepage</label><select name="status" aria-label="Status">${options(["draft", "published"])}</select><button class="wide">Save review</button></form><p id="msg" role="status"></p></section>
      <section data-panel="collections"><h2>Collections</h2><p class="muted">Best Picks, Features and Artists shown in the menu. An artist with nothing ticked shows every review under that exact name.</p><form id="c" class="box"><select name="kind" aria-label="Type"><option value="feature">Feature</option><option value="pick">Best Pick</option><option value="artist">Artist</option></select>${input("title", "Title or artist name")}
        <div class="checks">${reviews.map((r) => `<label><input type="checkbox" name="review_ids" value="${r.id}"> ${esc(r.title)}, ${esc(r.artist)}${r.status === "draft" ? " (draft)" : ""}</label>`).join("") || empty("Write a review first.")}</div>
        <label><input type="checkbox" name="on_home"> Show on homepage (features only)</label><button>Save collection</button></form>
        <div class="box">${sets.map((c) => `<div class="row"><span><b>${esc(c.title)}</b><br><small class="muted">${{ pick: "Best Pick", feature: "Feature", artist: "Artist" }[c.kind]}, ${c.review_ids.length} selected</small></span><button class="ghost" data-set="${c.id}">Edit</button><button class="ghost" data-del="${c.id}" data-table="collections">Delete</button></div>`).join("") || empty("No collections yet.")}</div></section>
      <section data-panel="about"><h2>About page</h2><form id="a" class="box">${writer("about-editor", "About page text")}<button>Save About page</button></form></section>
      <section data-panel="requests"><h2>Music requests</h2><div class="box">${requests.map((m) => `<div class="row"><span><b>${esc(m.song_title)}</b>, ${esc(m.artist)}<br>${m.listening_link ? `<a href="${esc(m.listening_link)}" target="_blank" rel="noopener">Listen</a>` : esc(m.classification)}<br><small class="muted">${esc(m.message)}</small></span><select data-status="${m.id}" aria-label="Status">${options(["Pending", "On Queue", "Listening", "Reviewed", "Declined"], m.status)}</select><button class="ghost" data-del="${m.id}" data-table="music_requests">Delete</button></div>`).join("") || empty("No requests yet.")}</div></section>
    </div>`;
    const show = (id) => {
      tab = id;
      app.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== id));
      app.querySelectorAll("aside [data-tab]").forEach((b) => b.setAttribute("aria-current", b.dataset.tab === id));
    };
    app.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
    show(tab);
    app.querySelectorAll("form.two [aria-label]").forEach((el) => {
      const label = document.createElement("label");
      label.textContent = el.getAttribute("aria-label");
      if (el.classList.contains("wide")) label.className = "wide";
      el.before(label); label.append(el);
    });
    const file = app.querySelector('[name="file"]'), preview = new Image();
    preview.className = "preview"; preview.alt = "Selected artwork"; preview.hidden = true; file.after(preview);
    file.onchange = () => { preview.hidden = !file.files[0]; if (file.files[0]) preview.src = URL.createObjectURL(file.files[0]); };
    let editing = null, editingSet = null;
    const editor = document.getElementById("editor");
    app.querySelectorAll(".editor").forEach((el) => (el.onpaste = (e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }));
    const aboutBox = document.getElementById("about-editor");
    aboutBox.innerHTML = rich(await aboutText());
    onSubmit("a", async () => {
      const { error } = await sb.from("site_text").upsert({ key: "about", content: MARK + clean(aboutBox) });
      toast(error ? error.message : "About page saved"); say("");
    });
    app.querySelectorAll("[data-cmd]").forEach((b) => {
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => {
        const box = b.closest(".writer").querySelector(".editor"), sel = getSelection(), cmd = b.dataset.cmd;
        if (!sel.rangeCount || !box.contains(sel.anchorNode)) return toast("Highlight some text first");
        if (cmd !== "createLink") return document.execCommand(cmd);
        if (sel.isCollapsed) return toast("Highlight the words to link");
        const range = sel.getRangeAt(0).cloneRange();
        let url = prompt("Paste the link", "https://")?.trim();
        if (!url || url === "https://") return;
        if (!/^https?:\/\//i.test(url)) url = "https://" + url;
        box.focus(); sel.removeAllRanges(); sel.addRange(range);
        document.execCommand("createLink", false, url);
      };
    });
    app.querySelectorAll("[data-set]").forEach((b) => b.onclick = () => {
      const c = sets.find((x) => x.id === b.dataset.set), f = document.getElementById("c");
      editingSet = c.id; f.kind.value = c.kind; f.title.value = c.title; f.on_home.checked = c.on_home;
      f.querySelectorAll('[name="review_ids"]').forEach((x) => (x.checked = c.review_ids.includes(x.value))); scrollTo(0, 0);
    });
    onSubmit("c", async (v, form) => {
      const row = { kind: v.kind, title: v.title, on_home: !!v.on_home, review_ids: new FormData(form).getAll("review_ids") };
      const { error } = await (editingSet ? sb.from("collections").update(row).eq("id", editingSet) : sb.from("collections").insert(row));
      if (error) return toast(error.message);
      await render(); toast("Collection saved");
    });
    document.getElementById("out").onclick = async () => { await sb.auth.signOut(); location.hash = "home"; };
    app.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => {
      editing = reviews.find((r) => r.id === b.dataset.edit);
      const f = document.getElementById("f");
      for (const el of f.elements) if (el.name && el.type !== "file") el.type === "checkbox" ? (el.checked = editing.is_featured) : (el.value = editing[el.name] ?? "");
      editor.innerHTML = rich(editing.review_content);
      document.getElementById("heading").textContent = "Edit review"; show("editor"); scrollTo(0, 0);
    });
    app.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (b.textContent === "Delete") return (b.textContent = "Confirm delete");
      const { error } = await sb.from(b.dataset.table).delete().eq("id", b.dataset.del);
      if (error) return toast(error.message);
      await render(); toast("Deleted");
    });
    app.querySelectorAll("[data-status]").forEach((s) => s.onchange = async () => {
      const { error } = await sb.from("music_requests").update({ status: s.value }).eq("id", s.dataset.status);
      toast(error ? error.message : "Status updated");
    });
    onSubmit("f", async ({ file, ...v }) => {
      v.is_featured = !!v.is_featured; v.rating = v.rating || null; v.verdict = v.verdict || null; v.review_content = MARK + clean(editor); v.listening_link = v.listening_link || null;
      if (file.size) {
        const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
        ok(await sb.storage.from("artwork").upload(path, file));
        v.artwork_url = sb.storage.from("artwork").getPublicUrl(path).data.publicUrl;
      }
      v.updated_at = new Date().toISOString();
      if (v.status === "published" && editing?.status !== "published") v.published_at = new Date().toISOString();
      if (!editing) v.slug = `${v.artist}-${v.title}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-") + "-" + Date.now().toString(36);
      ok(await (editing ? sb.from("reviews").update(v).eq("id", editing.id) : sb.from("reviews").insert(v)));
      await render(); toast("Review saved");
    });
  },
};
function toast(text) {
  const t = document.createElement("div");
  t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
  document.body.append(t); setTimeout(() => t.remove(), 3000);
}
function auth(title, fields, label, fn, after = "") {
  app.innerHTML = `<div class="narrow"><h1>${title}</h1><form id="f">${fields}<button>${label}</button></form><p id="msg" role="status"></p>${after}</div>`;
  app.querySelectorAll('input[type="password"]').forEach((el) => {
    const wrap = document.createElement("div"), eye = document.createElement("button");
    wrap.className = "search"; eye.type = "button"; eye.setAttribute("aria-label", "Show password"); eye.setAttribute("aria-pressed", "false");
    eye.innerHTML = icon('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>');
    eye.onclick = () => { const show = el.type === "password"; el.type = show ? "text" : "password"; eye.setAttribute("aria-pressed", show); eye.setAttribute("aria-label", show ? "Hide password" : "Show password"); };
    el.before(wrap); wrap.append(el, eye);
  });
  onSubmit("f", fn);
}
async function menus() {
  for (const [kind, page] of [["pick", "picks"], ["feature", "features"], ["artist", "artists"]]) {
    const all = await collections(kind);
    document.getElementById("m-" + kind).innerHTML = all.map((c) => `<a href="#${page}/${c.id}">${esc(c.title)}</a>`).join("");
  }
}
async function render() {
  menus().catch(() => {});
  document.activeElement?.blur();
  const [page, arg] = (location.hash.slice(1) || "home").split("/");
  document.title = "KAVO Reviews";
  app.className = page === "home" ? "home" : page === "admin" ? "admin" : ["kavo-desk", "forgot", "reset"].includes(page) ? "auth" : "";
  try { await (Object.hasOwn(pages, page) ? pages[page] : pages.home)(arg); }
  catch (err) { app.textContent = "This page couldn't load: " + err.message; }
}
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
