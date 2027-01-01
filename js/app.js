const sb = SUPABASE_URL && SUPABASE_ANON_KEY ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } }) : null;
const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const base = location.origin + location.pathname;
const plural = { Album: "Albums", EP: "EPs", Single: "Singles", Feature: "Features" };

async function published() {
  if (!sb) return [];
  const { data, error } = await sb.from("reviews").select("*").eq("status", "published").order("published_at", { ascending: false });
  if (error) throw error;
  return data;
}
const art = (r) => r.artwork_url ? `<img class="art" src="${esc(r.artwork_url)}" alt="Artwork for ${esc(r.title)} by ${esc(r.artist)}">` : `<div class="art">KAVO</div>`;
const meta = (r) => `<small class="meta"><b>${plural[r.category]}</b><span>${esc(r.genre)}</span><span>${new Date(r.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</span></small>`;
const verdicts = ["Flop", "Patchy", "Solid", "Stellar", "Flawless"];
const score = (r) => {
  if (r.rating == null) return "";
  const n = Math.min(5, Math.max(1, Math.round(r.rating)));
  return `<span class="score" role="img" aria-label="${n} out of 5 discs, ${verdicts[n - 1]}">${[1, 2, 3, 4, 5].map((i) => `<i class="disc${i <= n ? " on" : ""}"></i>`).join("")}<b>${verdicts[n - 1]}</b></span>`;
};
const card = (r) => `<a class="card" href="#review/${esc(r.slug)}">${art(r)}<div class="top"><h3>${esc(r.title)}</h3>${score(r)}</div><div class="muted">${esc(r.artist)}</div>${meta(r)}</a>`;
const section = (title, body, soft = "", link = "") => `<section class="${soft}"><div class="head"><h2>${title}</h2>${link}</div>${body}</section>`;
const grid = (list) => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p class="muted">No reviews here yet.</p>`;
const input = (name, label, type = "text", extra = "required") => `<input name="${name}" type="${type}" placeholder="${label}" aria-label="${label}" ${extra}>`;
const options = (list, sel) => list.map((o) => `<option ${o === sel ? "selected" : ""}>${o}</option>`).join("");
const say = (msg) => { const el = document.getElementById("msg"); if (el) el.textContent = msg; };

function onSubmit(id, fn) {
  document.getElementById(id).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, button = form.querySelector("button");
    if (!sb) return say("Hindi pa nakakabit ang Supabase (config.js).");
    button.disabled = true; say("Sandali…");
    try { await fn(Object.fromEntries(new FormData(form)), form); }
    catch (err) { say(err.message); }
    button.disabled = false;
  };
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

let tab = "overview";
const pages = {
  async home() {
    const list = await published();
    const lead = list.find((r) => r.is_featured) || list[0];
    const latest = list.filter((r) => r !== lead && r.category !== "Feature").slice(0, 4);
    const picks = list.filter((r) => r.is_featured).slice(0, 3);
    const finds = list.filter((r) => !r.is_featured).slice(0, 4);
    const more = (t) => `<a href="#reviews">${t}</a>`;
    const row = (r) => `<a class="line" href="#review/${esc(r.slug)}">${art(r)}<div><h3>${esc(r.title)}</h3><div class="muted">${esc(r.artist)}</div>${meta(r)}</div>${score(r)}</a>`;
    const stack = list.length ? list.slice(0, 3).map(art).join("") : '<i class="vinyl"></i>'.repeat(3);
    app.innerHTML = `<section class="hero"><div><h1>Music, heard<br>and reviewed.</h1><p class="muted">An independent digital music magazine dedicated to exploring, reviewing, and celebrating music.</p>${list.length ? '<a class="btn" href="#reviews">Read the reviews</a> ' : ""}<a class="btn ghost" href="#request">Request a review</a></div><div class="stack">${stack}</div></section>
    ${lead ? `<section class="feature"><a class="sleeve" href="#review/${esc(lead.slug)}">${art(lead)}</a><div><p>Featured review</p><h2>${esc(lead.title)}</h2><h3>${esc(lead.artist)}</h3><p>${esc(lead.seo_description || lead.review_content.slice(0, 140))}</p>${score(lead)}${meta(lead)}<p><a class="btn light" href="#review/${esc(lead.slug)}">Read the review</a></p></div></section>` : ""}
    ${latest.length ? section("Latest reviews", grid(latest), "", more("All reviews")) : ""}
    ${picks.length ? section("Editor's picks", grid(picks), "soft picks") : ""}
    ${list.length > 1 ? section("Recently published", list.slice(0, 5).map(row).join(""), "", more("Open the archive")) : ""}
    ${finds.length ? section("Music discoveries", grid(finds), "soft") : ""}
    <section class="cta"><h2>Got a record in mind?<br>Let KAVO hear it.</h2><p>No account needed. A title, an artist and a link are enough.</p><a class="btn light" href="#request">Request a review</a></section>`;
  },
  async reviews(cat) {
    const list = await published();
    app.innerHTML = `<h1>Reviews</h1><form id="filter" class="grid">${input("q", "Search title or artist", "search", "")}
      <select name="category" aria-label="Category"><option value="">All categories</option>${options(["Album", "EP", "Single", "Feature"], cat)}</select>
      <select name="genre" aria-label="Genre"><option value="">All genres</option>${options([...new Set(list.map((r) => esc(r.genre)).filter(Boolean))])}</select>
      <select name="sort" aria-label="Sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="top">Highest rated</option></select></form><div id="results"></div>`;
    const f = document.getElementById("filter");
    const draw = () => {
      const { q, category, genre, sort } = Object.fromEntries(new FormData(f));
      const found = list.filter((r) => `${r.title} ${r.artist}`.toLowerCase().includes(q.toLowerCase()) && (!category || r.category === category) && (!genre || r.genre === genre));
      if (sort === "old") found.reverse();
      if (sort === "top") found.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      document.getElementById("results").innerHTML = grid(found);
    };
    f.category.value = cat || ""; f.oninput = draw; f.onsubmit = (e) => e.preventDefault(); draw();
  },
  async review(slug) {
    const r = (await published()).find((x) => x.slug === slug);
    if (!r) return (app.innerHTML = "<h1>Review not found</h1>");
    document.title = `${r.title} by ${r.artist} | KAVO Reviews`;
    app.innerHTML = `<article class="story">${art(r)}<div><h1>${esc(r.title)}</h1><h2>${esc(r.artist)}</h2><p class="muted">${score(r)} ${meta(r)}</p>
      <div class="body">${esc(r.review_content)}</div>${r.listening_link ? `<p><a href="${esc(r.listening_link)}" target="_blank" rel="noopener">Listen to this release</a></p>` : ""}</div></article>`;
  },
  about() {
    app.innerHTML = `<div class="narrow"><h1>About KAVO</h1><p class="stand">Music, heard and reviewed.</p><div class="body"><p>KAVO Reviews is an independent digital music magazine dedicated to exploring, reviewing, and celebrating music. It features thoughtful reviews of albums, EPs, and singles, offering honest opinions, musical insights, and discoveries.</p><p>More than just a collection of ratings, KAVO is a space for music criticism, appreciation, and conversations about the sounds that shape our listening experiences.</p><p>One owner and editor writes and publishes every review.</p></div></div>`;
  },
  request() {
    app.innerHTML = `<div class="narrow"><h1>Got a record in mind?</h1><p>Let KAVO hear it.</p><form id="f">${input("song_title", "Song or album title")}${input("artist", "Artist name")}${input("listening_link", "Spotify or YouTube link", "url")}
      <textarea name="message" rows="4" maxlength="1000" placeholder="Message (optional)" aria-label="Message"></textarea><input name="website" hidden tabindex="-1"><button>Send request</button></form><p id="msg" role="status"></p></div>`;
    onSubmit("f", async ({ website, ...v }, form) => {
      if (!website) ok(await sb.from("music_requests").insert(v));
      form.reset(); say("Natanggap na ang request mo. Salamat!");
    });
  },
  login() {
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
    if (!sb || !ok(await sb.rpc("is_admin"))) return (location.hash = "login");
    const reviews = ok(await sb.from("reviews").select("*").order("created_at", { ascending: false }));
    const requests = ok(await sb.from("music_requests").select("*").order("created_at", { ascending: false }));
    const drafts = reviews.filter((r) => r.status === "draft").length;
    const published = reviews.length - drafts;
    const day = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    const badge = (t) => `<em class="badge ${t}">${t}</em>`;
    const empty = (t) => `<p class="muted">${t}</p>`;
    const activity = [...reviews.map((r) => [r.updated_at, `Review: ${esc(r.title)}`]), ...requests.map((m) => [m.created_at, `Request: ${esc(m.song_title)}`])].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
    const line = (a, b) => `<div class="row"><span>${a}</span><small class="muted">${b}</small></div>`;
    app.innerHTML = `<aside><a class="logo" href="#home">KAVO</a>${[["overview", "Overview"], ["reviews", "Reviews"], ["editor", "Write a review"], ["requests", "Requests"]].map(([id, t]) => `<button data-tab="${id}">${t}</button>`).join("")}<a href="#home">View site</a><button id="out">Sign out</button></aside>
    <div class="work">
      <section data-panel="overview"><h2>Overview</h2>
        <div class="stats">${[["Published", published], ["Drafts", drafts], ["Requests", requests.length]].map(([t, n]) => `<div class="box"><b>${n}</b>${t}</div>`).join("")}</div>
        <button data-tab="editor">Write a review</button>
        <div class="cols"><div class="box"><h3>Recent activity</h3>${activity.map(([d, t]) => line(t, day(d))).join("") || empty("No activity yet.")}</div>
        <div class="box"><h3>Recently published</h3>${reviews.filter((r) => r.status === "published").slice(0, 6).map((r) => line(esc(r.title), day(r.published_at))).join("") || empty("Nothing published yet.")}</div></div></section>
      <section data-panel="reviews"><h2>Reviews</h2><div class="box">${reviews.map((r) => `<div class="row"><span><b>${esc(r.title)}</b><br><small class="muted">${esc(r.artist)}, ${esc(r.category)}</small></span>${badge(r.status)}<button class="ghost" data-edit="${r.id}">Edit</button><button class="ghost" data-del="${r.id}" data-table="reviews">Delete</button></div>`).join("") || empty("No reviews yet. Write your first one.")}</div></section>
      <section data-panel="editor"><h2 id="heading">New review</h2><form id="f" class="box two">${input("title", "Title")}${input("artist", "Artist")}<select name="category" aria-label="Category">${options(["Album", "EP", "Single", "Feature"])}</select>
        ${input("genre", "Genre", "text", "")}<select name="rating" aria-label="Rating"><option value="">No rating</option>${verdicts.map((v, i) => `<option value="${i + 1}">${"●".repeat(i + 1)}${"○".repeat(4 - i)} ${v}</option>`).join("")}</select>${input("listening_link", "Spotify or YouTube link", "url", "")}
        <label class="wide">Artwork (max 4 MB) <input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <textarea class="wide" name="review_content" rows="14" placeholder="Write the review" aria-label="Review"></textarea>
        <label><input type="checkbox" name="is_featured" style="width:auto"> Feature on homepage</label><select name="status" aria-label="Status">${options(["draft", "published"])}</select><button class="wide">Save review</button></form><p id="msg" role="status"></p></section>
      <section data-panel="requests"><h2>Music requests</h2><div class="box">${requests.map((m) => `<div class="row"><span><b>${esc(m.song_title)}</b>, ${esc(m.artist)}<br><a href="${esc(m.listening_link)}" target="_blank" rel="noopener">Listen</a><br><small class="muted">${esc(m.message)}</small></span><select data-status="${m.id}" aria-label="Status">${options(["Pending", "On Queue", "Listening", "Reviewed", "Declined"], m.status)}</select><button class="ghost" data-del="${m.id}" data-table="music_requests">Delete</button></div>`).join("") || empty("No requests yet.")}</div></section>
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
    let editing = null;
    document.getElementById("out").onclick = async () => { await sb.auth.signOut(); location.hash = "home"; };
    app.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => {
      editing = reviews.find((r) => r.id === b.dataset.edit);
      const f = document.getElementById("f");
      for (const el of f.elements) if (el.name && el.type !== "file") el.type === "checkbox" ? (el.checked = editing.is_featured) : (el.value = editing[el.name] ?? "");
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
      v.is_featured = !!v.is_featured; v.rating = v.rating || null; v.listening_link = v.listening_link || null;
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
  onSubmit("f", fn);
}
async function render() {
  const [page, arg] = (location.hash.slice(1) || "home").split("/");
  document.title = "KAVO Reviews";
  app.className = page === "home" ? "home" : page === "admin" ? "admin" : ["login", "forgot", "reset"].includes(page) ? "auth" : "";
  try { await (Object.hasOwn(pages, page) ? pages[page] : pages.home)(arg); }
  catch (err) { app.textContent = "May problema sa pag-load: " + err.message; }
}
addEventListener("hashchange", () => { scrollTo(0, 0); render(); });
render();
