// nahamus.com sign-in and project board.
// The page itself is public; the project list lives in Firestore, readable and writable only by
// the owner's account (firebase/firestore.rules). Signed out, nothing about the projects is here.
import {
  initializeApp, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
  getFirestore, collection, doc, getDocs, setDoc, deleteDoc, serverTimestamp,
} from "./lib/firebase.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const projectsCol = collection(db, "projects");

const STATUSES = [["active", "Active"], ["paused", "Paused"], ["done", "Done"]];
const HOSTING = { pages: "GitHub Pages", firebase: "Firebase Hosting", apphosting: "App Hosting", other: "Other" };
let projects = [];      // [{ id, name, url, repo, hosting, status, archived }]
let editingId = null;   // null = adding a new one

// ---------- sign-in ----------
// signedIn: "" (signed out), "denied" (wrong account) or "failed" (signed in, but the list didn't load)
function showLanding(msg, signedIn = "") {
  document.body.classList.remove("signed-in");
  $("board").hidden = true;
  $("signIn").hidden = !!signedIn;
  $("signIn").disabled = false;
  $("authMsg").hidden = !msg;
  $("authMsg").textContent = msg || "";
  $("signOutDenied").hidden = signedIn !== "denied";
  $("retryLoad").hidden = signedIn !== "failed";
}

$("signIn").addEventListener("click", async () => {
  $("signIn").disabled = true;
  $("authMsg").hidden = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    await signInWithPopup(auth, provider);
  } catch (e) {
    const quiet = ["auth/popup-closed-by-user", "auth/cancelled-popup-request"];
    showLanding(quiet.includes(e.code) ? "" : e.code === "auth/popup-blocked"
      ? "The sign-in window was blocked. Allow pop-ups for this site and try again."
      : "Couldn't sign in. Try again.");
  }
});
for (const id of ["signOut", "signOutDenied"]) $(id).addEventListener("click", () => signOut(auth));

async function openBoard() {
  try {
    await loadProjects();
  } catch (e) {
    if (e.code === "permission-denied") showLanding("This account doesn't have access.", "denied");
    else showLanding("Couldn't load your projects. Check your connection.", "failed");
    return;
  }
  document.body.classList.add("signed-in");
  $("board").hidden = false;
  render();
}

onAuthStateChanged(auth, (user) => {
  if (!user) { projects = []; showLanding(""); return; }
  openBoard();
});
$("retryLoad").addEventListener("click", () => { $("retryLoad").hidden = true; openBoard(); });

// ---------- data ----------
async function loadProjects() {
  const snap = await getDocs(projectsCol);
  projects = snap.docs.map((d) => ({ id: d.id, ...clean(d.data()) }));
}

// Only the fields the board knows, trimmed and checked (also what the rules allow)
function clean(p) {
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const url = str(p.url, 300);
  return {
    name: str(p.name, 80),
    url: /^https?:\/\/[^\s]+$/i.test(url) ? url : "",
    repo: /^[\w.-]+\/[\w.-]+$/.test(str(p.repo, 120)) ? str(p.repo, 120) : "",
    hosting: HOSTING[p.hosting] ? p.hosting : "other",
    status: STATUSES.some(([k]) => k === p.status) ? p.status : "active",
    archived: p.archived === true,   // the GitHub repo is archived (read-only)
  };
}

function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "project";
}

async function save(id, data) {
  await setDoc(doc(projectsCol, id), { ...data, updatedAt: serverTimestamp() });
}

// ---------- board ----------
function host(url) {
  try { const u = new URL(url); return (u.host + u.pathname).replace(/\/$/, ""); } catch { return ""; }
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function card(p) {
  const c = el("article", p.archived ? "card archived" : "card");
  const top = el("div", "card-top");
  top.append(el("span", `dot ${p.status}`));
  let name;
  if (p.url) {
    name = el("a", "card-name", p.name);
    name.href = p.url; name.target = "_blank"; name.rel = "noopener noreferrer";
  } else {
    name = el("span", "card-name", p.name);
  }
  top.append(name);
  c.append(top, el("div", "card-host", host(p.url) || "No site"));
  const foot = el("div", "card-foot");
  foot.append(el("span", "badge", HOSTING[p.hosting]));
  if (p.archived) foot.append(el("span", "badge archived-badge", "Archived"));
  if (p.repo) {
    const r = el("a", "", "Repo ↗");
    r.href = `https://github.com/${p.repo}`; r.target = "_blank"; r.rel = "noopener noreferrer";
    r.title = p.repo;
    foot.append(r);
  }
  const edit = el("button", "edit", "Edit");
  edit.type = "button";
  edit.setAttribute("aria-label", `Edit ${p.name}`);
  edit.addEventListener("click", () => openEditor(p));
  foot.append(edit);
  c.append(foot);
  return c;
}

// A site on its own domain (a nahamus.com subdomain, or any domain you own),
// not a hosting provider's default address
const PROVIDER_HOSTS = /(^|\.)(github\.io|web\.app|firebaseapp\.com|hosted\.app|vercel\.app|netlify\.app|pages\.dev)$/i;
function hasCustomDomain(p) {
  try { return !PROVIDER_HOSTS.test(new URL(p.url).hostname); } catch { return false; }
}

function render() {
  const groups = $("groups");
  groups.replaceChildren();
  // archived repos sink to the end of their section
  const byName = (a, b) => (a.archived - b.archived) || a.name.localeCompare(b.name);
  const addGroup = (label, list) => {
    if (!list.length) return;
    const g = el("section", "group");
    const h = el("h2", "", label);
    h.append(el("span", "count", String(list.length)));
    const cards = el("div", "cards");
    cards.append(...list.sort(byName).map(card));
    g.append(h, cards);
    groups.append(g);
  };
  // Sites on their own domains first (each card's dot still shows its status), then the rest by status
  addGroup("Custom domains", projects.filter(hasCustomDomain));
  const rest = projects.filter((p) => !hasCustomDomain(p));
  for (const [key, label] of STATUSES) addGroup(label, rest.filter((p) => p.status === key));
  $("empty").hidden = projects.length > 0;
}

// ---------- add / edit ----------
const form = $("editForm");
const f = form.elements;   // form.name would be the form's own name, so go through .elements

function openEditor(p) {
  editingId = p ? p.id : null;
  $("editorTitle").textContent = p ? "Edit project" : "New project";
  f.name.value = p?.name ?? "";
  f.url.value = p?.url ?? "";
  f.repo.value = p?.repo ?? "";
  f.hosting.value = p?.hosting ?? "pages";
  f.status.value = p?.status ?? "active";
  f.archived.checked = p?.archived ?? false;
  $("deleteProject").hidden = !p;
  $("editErr").hidden = true;
  $("editor").showModal();
  f.name.focus();
}

function formError(text) {
  $("editErr").textContent = text;
  $("editErr").hidden = false;
}

$("addProject").addEventListener("click", () => openEditor(null));
$("editCancel").addEventListener("click", () => $("editor").close());

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const raw = {
    name: f.name.value, url: f.url.value, repo: f.repo.value,
    hosting: f.hosting.value, status: f.status.value, archived: f.archived.checked,
  };
  const data = clean(raw);
  if (!data.name) return formError("Give it a name.");
  if (raw.url.trim() && !data.url) return formError("The site must be a full https:// address.");
  if (raw.repo.trim() && !data.repo) return formError("Repo should look like owner/name.");
  let id = editingId;
  if (!id) {
    id = slug(data.name);
    while (projects.some((p) => p.id === id)) id += "-2";
  }
  try {
    await save(id, data);
  } catch {
    return formError("Couldn't save. Try again.");
  }
  const i = projects.findIndex((p) => p.id === id);
  if (i >= 0) projects[i] = { id, ...data }; else projects.push({ id, ...data });
  $("editor").close();
  render();
});

$("deleteProject").addEventListener("click", async () => {
  const p = projects.find((x) => x.id === editingId);
  if (!p || !confirm(`Delete ${p.name}?`)) return;
  try {
    await deleteDoc(doc(projectsCol, p.id));
  } catch {
    return formError("Couldn't delete. Try again.");
  }
  projects = projects.filter((x) => x.id !== p.id);
  $("editor").close();
  render();
});

// ---------- import (one-time, for a starting list) ----------
const importForm = $("importForm");
$("importOpen").addEventListener("click", () => {
  importForm.elements.json.value = "";
  $("importErr").hidden = true;
  $("importer").showModal();
});
$("importCancel").addEventListener("click", () => $("importer").close());

importForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const err = (t) => { $("importErr").textContent = t; $("importErr").hidden = false; };
  let list;
  try { list = JSON.parse(importForm.elements.json.value); } catch { return err("That isn't valid JSON."); }
  if (!Array.isArray(list) || !list.length) return err("Expected a JSON array of projects.");
  const items = list.map(clean).filter((p) => p.name);
  if (!items.length) return err("None of those have a name.");
  const used = new Set(projects.map((p) => p.id));
  try {
    for (const p of items) {
      let id = slug(p.name);
      while (used.has(id)) id += "-2";
      used.add(id);
      await save(id, p);
      projects.push({ id, ...p });
    }
  } catch {
    render();
    return err("Some projects couldn't be saved. Try again.");
  }
  $("importer").close();
  render();
});
