const sections = ["materials", "formulations", "experiments", "products", "projects", "machines", "videos"];
class Fault extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
const demand = (ok, status = 403, code = "forbidden") => {
  if (!ok) throw new Fault(status, code);
};
function permissions(m) {
  if (m?.role === "admin") return { view: sections, edit: sections };
  if (m?.permissionsVersion === 1) return { view: sections.filter((s) => m.viewPermissions?.includes(s) || m.editPermissions?.includes(s)), edit: sections.filter((s) => m.editPermissions?.includes(s)) };
  return { view: sections.filter((s) => m?.sections?.includes(s) || ["products", "machines"].includes(s) && m?.sections?.includes("production")), edit: [] };
}
const isId = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{10,150}$/.test(x);
const isMediaId = (x) => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x);
const isHash = (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
function validUpload(a) {
  demand(a && isMediaId(a.id) && isHash(a.sha256) && Number.isSafeInteger(a.size) && a.size > 0 && a.size <= 104857600, 400, "invalid-upload");
  demand(typeof a.name === "string" && a.name.length > 0 && a.name.length <= 300 && typeof a.mime === "string" && a.mime.length > 0 && a.mime.length < 150, 400, "invalid-upload");
  demand(a.context && sections.includes(a.context.section) && Object.keys(a.context).every((k) => ["section", "record", "category", "factory", "stage"].includes(k)) && Object.values(a.context).every((v) => typeof v === "string" && v.length <= 300), 400, "invalid-context");
  return { id: a.id, name: a.name, mime: a.mime, size: a.size, sha256: a.sha256, context: a.context };
}
const label = (v, f) => String(v || f).normalize("NFKC").replace(/[\x00-\x1f/\\]/g, "-").trim().slice(0, 120) || f;
function folders(c) {
  const r = label(c.record, "مرفقات عامة");
  switch (c.section) {
    case "materials":
      return ["البحوث والتطوير", "الخامات", r, label(c.category, "الصور والمستندات")];
    case "formulations":
      return ["البحوث والتطوير", "الخلطات", label(c.factory, "غير مصنف"), r];
    case "experiments":
      return ["البحوث والتطوير", "التجارب", r, label(c.category, "المرفقات")];
    case "projects":
      return ["البحوث والتطوير", "المشاريع", r, label(c.stage, "المراحل")];
    case "products":
      return ["الإنتاج", "المنتجات", r, label(c.category, "الصور والمواصفات")];
    case "machines":
      return ["الإنتاج", "الماكينات", r];
    case "videos":
      return ["الإنتاج", "الفيديوهات", label(c.category, "أخرى")];
  }
}
const quote = (s) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
function unpack(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if (v.arrayValue) return (v.arrayValue.values || []).map(unpack);
  if (v.mapValue) return fields(v.mapValue.fields || {});
  return v.timestampValue;
}
const fields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, unpack(v)]));
function rangeHeader(value, size) {
  const m = /^bytes=(\d+)-(\d+)$/.exec(value || "");
  demand(m, 400, "range-required");
  const start = Number(m[1]), end = Number(m[2]);
  demand(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end >= start && end < size && end - start < 1048576, 416, "invalid-range");
  return { start, end };
}
function sessionURL(s) {
  try {
    const u = new URL(s);
    return u.origin === "https://www.googleapis.com" && !u.username && !u.password && u.pathname === "/upload/drive/v3/files" && u.searchParams.get("uploadType") === "resumable" && !!u.searchParams.get("upload_id");
  } catch {
    return false;
  }
}
function descriptorValid(d, owner) {
  return d && (!d.owner || d.owner === owner) && isId(d.driveId) && isHash(d.sha256) && Number.isSafeInteger(d.size) && d.size > 0 && d.size <= 104857600 && sections.includes(d.context?.section);
}
async function fetchDirect(net, url, init = {}) {
  const response = await net(url, { ...init, redirect: "manual" });
  demand(response.status < 300 || response.status >= 400, 502, "upstream-redirect-blocked");
  return response;
}
const encode = (b) => {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const decode = (s) => {
  demand(typeof s === "string" && /^[\w-]+$/.test(s), 400, "invalid-encoding");
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
};
async function key(secret) {
  const b = decode(secret);
  demand(b.length === 32, 503, "gateway-not-configured");
  return crypto.subtle.importKey("raw", b, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = new TextEncoder().encode(JSON.stringify(value));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("KBS gateway upload v1") }, await key(secret), data);
  return encode(iv) + "." + encode(new Uint8Array(encrypted));
}
async function unseal(token, secret) {
  try {
    demand(typeof token === "string" && token.length < 12e3);
    const [iv, body2, ...extra] = token.split(".");
    demand(!extra.length);
    const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv), additionalData: new TextEncoder().encode("KBS gateway upload v1") }, await key(secret), decode(body2));
    const value = JSON.parse(new TextDecoder().decode(data));
    demand(value.exp > Date.now(), 410, "upload-session-expired");
    return value;
  } catch (e) {
    if (e.code === "upload-session-expired") throw e;
    demand(false, 403, "invalid-upload-session");
  }
}
let certs = null, expires = 0, lastRefresh = 0;
async function claims(token, env, net, stage) {
  stage("jwt-claims");
  let h, c, s, parts;
  try {
    parts = token.split(".");
    demand(parts.length === 3);
    h = JSON.parse(new TextDecoder().decode(decode(parts[0])));
    c = JSON.parse(new TextDecoder().decode(decode(parts[1])));
    s = decode(parts[2]);
  } catch {
    throw new Fault(401, "invalid-session");
  }
  const now = Math.floor(Date.now() / 1e3);
  demand(h.alg === "RS256" && typeof h.kid === "string" && c.aud === env.FIREBASE_PROJECT_ID && c.iss === "https://securetoken.google.com/" + env.FIREBASE_PROJECT_ID && typeof c.sub === "string" && c.sub.length > 0 && c.sub.length <= 128 && Number.isInteger(c.exp) && c.exp > now && Number.isInteger(c.iat) && c.iat <= now && Number.isInteger(c.auth_time) && c.auth_time <= now && typeof c.email === "string", 401, "invalid-session");
  if (!certs || expires < Date.now() || !certs.some((k) => k.kid === h.kid) && Date.now() - lastRefresh > 6e4) {
    stage("jwt-certificates");
    const r = await fetchDirect(net, "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
    demand(r.ok, 503, "identity-unavailable");
    certs = (await r.json()).keys;
    lastRefresh = Date.now();
    expires = Date.now() + Math.min(3600, Number(/max-age=(\d+)/.exec(r.headers.get("cache-control") || "")?.[1] || 300)) * 1e3;
  }
  const jwk = certs.find((k) => k.kid === h.kid);
  demand(jwk, 401, "invalid-session");
  stage("jwt-key-import");
  const key2 = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  stage("jwt-signature");
  demand(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key2, s, new TextEncoder().encode(parts[0] + "." + parts[1])), 401, "invalid-session");
  return c;
}
function firestore(env, token, net) {
  const base = "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/databases/(default)/documents";
  async function call(path, init = {}) {
    return fetchDirect(net, base + path, { ...init, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...init.headers } });
  }
  return {
    async get(path) {
      const r = await call("/" + path.split("/").map(encodeURIComponent).join("/"));
      if (r.status === 404) return null;
      demand(r.ok, r.status === 403 ? 403 : 503, r.status === 403 ? "file-forbidden" : "database-unavailable");
      return fields((await r.json()).fields || {});
    },
    async byField(owner, collection, field, value, view) {
      if (!view.length) return [];
      const filters = [{ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } }];
      if (collection !== "directPhotos") filters.push({ fieldFilter: { field: { fieldPath: "context.section" }, op: "IN", value: { arrayValue: { values: view.map((s) => ({ stringValue: s })) } } } });
      const structuredQuery = { from: [{ collectionId: collection }], where: filters.length === 1 ? filters[0] : { compositeFilter: { op: "AND", filters } }, limit: 2 };
      const r = await call("/users/" + encodeURIComponent(owner) + ":runQuery", { method: "POST", body: JSON.stringify({ structuredQuery }) });
      if (r.status === 403) return [];
      demand(r.ok, 503, "file-index-unavailable");
      return (await r.json()).filter((x) => x.document).map((x) => fields(x.document.fields || {}));
    },
    async byDriveId(owner, collection, id, view) {
      return this.byField(owner, collection, "driveId", id, view);
    },
    async byId(owner, collection, id, view) {
      return this.byField(owner, collection, "id", id, view);
    }
  };
}
async function authenticate(request, env, net = fetch, stage = () => {
}) {
  const token = request.headers.get("Authorization")?.match(/^Bearer ([\w.-]+)$/)?.[1];
  demand(token && token.length < 16e3, 401, "sign-in-required");
  const c = await claims(token, env, net, stage);
  stage("firebase-account");
  const r = await fetchDirect(net, "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_API_KEY), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }) });
  if (r.status >= 500 || r.status === 429) throw new Fault(503, "identity-unavailable");
  demand(r.ok, 401, "sign-in-required");
  const u = (await r.json()).users?.[0];
  demand(u && u.localId === c.sub && !u.disabled && u.email?.toLowerCase() === c.email.toLowerCase() && Number(u.validSince || 0) <= c.auth_time, 401, "sign-in-required");
  const store = firestore(env, token, net), email = c.email.toLowerCase(), owner = c.sub === env.KBS_OWNER_UID && email === env.KBS_OWNER_EMAIL.toLowerCase();
  if (owner) return { uid: c.sub, owner: env.KBS_OWNER_UID, isOwner: true, view: ["materials", "formulations", "experiments", "products", "projects", "machines", "videos"], edit: ["materials", "formulations", "experiments", "products", "projects", "machines", "videos"], store };
  stage("firebase-membership");
  const m = await store.get("workspaceAccess/" + email);
  if (m) {
    demand(m.active === true && !m.deleted && m.loginMode !== "pin" && m.ownerUid === env.KBS_OWNER_UID && (u.emailVerified === true || m.userUid === c.sub));
    const p2 = permissions(m);
    return { uid: c.sub, owner: m.ownerUid, isOwner: false, ...p2, store };
  }
  const legacyOwner = c.workspaceOwnerUid || c.materialsOwnerUid;
  demand(u.emailVerified === true && legacyOwner === env.KBS_OWNER_UID && ["admin", "viewer"].includes(c.role));
  const p = permissions({ role: c.role, sections: c.sections || [] });
  return { uid: c.sub, owner: env.KBS_OWNER_UID, isOwner: false, ...p, store };
}
let cached = null;
function drive(env, net = fetch) {
  async function token() {
    if (cached?.refresh === env.DRIVE_REFRESH_TOKEN && cached.exp > Date.now()) return cached.token;
    demand(env.DRIVE_CLIENT_ID && env.DRIVE_CLIENT_SECRET && env.DRIVE_REFRESH_TOKEN, 503, "owner-drive-not-connected");
    const r = await fetchDirect(net, "https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: env.DRIVE_CLIENT_ID, client_secret: env.DRIVE_CLIENT_SECRET, refresh_token: env.DRIVE_REFRESH_TOKEN, grant_type: "refresh_token" }) });
    demand(r.ok, 503, "owner-drive-reconnect-required");
    const t = await r.json();
    demand(t.access_token && t.token_type?.toLowerCase() === "bearer", 503, "owner-drive-reconnect-required");
    cached = { refresh: env.DRIVE_REFRESH_TOKEN, token: t.access_token, exp: Date.now() + Math.max(0, Number(t.expires_in || 300) - 60) * 1e3 };
    return t.access_token;
  }
  async function call(path, init = {}) {
    const url = path.startsWith("https://") ? path : "https://www.googleapis.com/drive/v3/" + path;
    if (path.startsWith("https://")) demand(sessionURL(url) || url === "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", 400, "invalid-drive-destination");
    const r = await net(url, { ...init, redirect: "manual", headers: { Authorization: "Bearer " + await token(), "Cache-Control": "no-store", ...init.headers } });
    if (r.status === 401) cached = null;
    demand(![301, 302, 303, 307].includes(r.status), 502, "drive-redirect-blocked");
    return r;
  }
  async function json(path, init = {}) {
    const r = await call(path, init);
    if (r.status === 404) throw new Fault(404, "file-not-found");
    demand(r.ok, r.status === 403 ? 403 : 502, r.status === 403 ? "drive-file-unavailable" : "drive-unavailable");
    return r.json();
  }
  const meta = (id) => {
    demand(isId(id), 400, "invalid-drive-id");
    return json("files/" + id + "?fields=id,name,mimeType,size,sha256Checksum,trashed,parents,appProperties");
  };
  async function rooted(f) {
    demand(!f.trashed && f.mimeType !== "application/vnd.google-apps.shortcut", 403, "file-outside-workspace");
    let parents = f.parents || [], seen = /* @__PURE__ */ new Set([f.id]);
    for (let depth = 0; depth < 16 && parents.length; depth++) {
      if (parents.includes(env.KBS_DRIVE_ROOT_ID)) return;
      demand(parents.length === 1 && !seen.has(parents[0]), 403, "file-outside-workspace");
      seen.add(parents[0]);
      const p = await meta(parents[0]);
      demand(!p.trashed && p.mimeType === "application/vnd.google-apps.folder", 403, "file-outside-workspace");
      parents = p.parents || [];
    }
    throw new Fault(403, "file-outside-workspace");
  }
  async function list(q) {
    const params = new URLSearchParams({ q, fields: "files(id,name,mimeType,size,sha256Checksum,trashed,parents,appProperties)", pageSize: "2" });
    return (await json("files?" + params)).files || [];
  }
  async function folder(parent, name) {
    demand(isId(parent));
    const q = "'" + quote(parent) + "' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder' and name = '" + quote(name) + "'";
    const files = await list(q);
    demand(files.length < 2, 409, "duplicate-folders");
    if (files.length) return files[0].id;
    return (await json("files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parent] }) })).id;
  }
  return { call, json, meta, rooted, list, folder };
}
const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store, private", "Pragma": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const result = (body2, status = 200, extra = {}) => new Response(JSON.stringify(body2), { status, headers: { ...headers, ...extra } });
function config(env) {
  demand(env.FIREBASE_PROJECT_ID && env.FIREBASE_API_KEY && env.KBS_OWNER_EMAIL && isId(env.KBS_OWNER_UID) && isId(env.KBS_DRIVE_ROOT_ID) && /^[A-Za-z0-9_-]{43}$/.test(env.SESSION_KEY || ""), 503, "gateway-not-configured");
  demand(env.DRIVE_CLIENT_ID && env.DRIVE_CLIENT_SECRET && env.DRIVE_REFRESH_TOKEN, 503, "owner-drive-not-connected");
}
function nativeMatch(f, d, p) {
  const a = f.appProperties || {};
  demand(a.kbsOwner === p.owner && a.kbsMediaId === d.id && a.kbsSection === d.context.section && a.kbsSHA256 === d.sha256, 403, "file-index-mismatch");
}
async function resolve(ref, p, d) {
  demand(ref && Object.keys(ref).length === 1, 400, "invalid-reference");
  let record, kind;
  if (isMediaId(ref.mediaId)) {
    record = p.isOwner ? await p.store.get("users/" + p.owner + "/nativeMedia/" + ref.mediaId) : (await p.store.byId(p.owner, "nativeMedia", ref.mediaId, p.view))[0];
    kind = "native";
    if (!record) {
      record = p.isOwner ? await p.store.get("users/" + p.owner + "/directMedia/" + ref.mediaId) : (await p.store.byId(p.owner, "directMedia", ref.mediaId, p.view))[0];
      kind = "legacy";
    }
    demand(record && record.id === ref.mediaId, 404, "file-reference-not-found");
  } else if (isHash(ref.photoHash)) {
    record = await p.store.get("users/" + p.owner + "/directPhotos/" + ref.photoHash);
    kind = "legacy";
    demand(record && record.sha256 === ref.photoHash, 404, "photo-reference-not-found");
    record = { ...record, id: "photo-" + ref.photoHash, context: { section: "materials" } };
  } else if (isId(ref.driveId)) {
    for (const collection of ["nativeMedia", "directMedia"]) {
      const found = await p.store.byDriveId(p.owner, collection, ref.driveId, p.view);
      if (found.length) {
        record = found[0];
        kind = collection === "nativeMedia" ? "native" : "legacy";
        break;
      }
    }
    if (!record && p.view.includes("materials")) {
      const found = await p.store.byDriveId(p.owner, "directPhotos", ref.driveId, p.view);
      if (found.length) {
        record = { ...found[0], id: "photo-" + found[0].sha256, context: { section: "materials" } };
        kind = "legacy";
      }
    }
    if (!record && p.isOwner) {
      const f2 = await d.meta(ref.driveId);
      await d.rooted(f2);
      demand(isHash(f2.sha256Checksum) && Number(f2.size) > 0, 400, "unsupported-file");
      return { f: f2, record: null };
    }
    demand(record, 403, "file-reference-not-authorized");
  } else throw new Fault(400, "invalid-reference");
  demand(descriptorValid(record, p.owner) && p.view.includes(record.context.section));
  const f = await d.meta(record.driveId);
  await d.rooted(f);
  demand(f.sha256Checksum === record.sha256 && Number(f.size) === record.size, 409, "file-integrity-mismatch");
  if (kind === "native") nativeMatch(f, record, p);
  return { f, record };
}
function uploadMeta(f, a, p) {
  nativeMatch(f, a, p);
  demand(f.name === a.name && f.mimeType === a.mime && Number(f.size) === a.size && f.sha256Checksum === a.sha256 && !f.trashed, 409, "upload-integrity-mismatch");
}
function googleValue(r) {
  return { status: r.status, location: r.headers.get("Location"), range: r.headers.get("Range"), etag: r.headers.get("ETag"), contentRange: r.headers.get("Content-Range") };
}
async function body(request, max = 15e5) {
  demand(Number(request.headers.get("content-length") || 0) <= max, 413, "request-too-large");
  const reader = request.body?.getReader();
  demand(reader, 400, "invalid-request");
  let size = 0, parts = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Fault(413, "request-too-large");
    }
    parts.push(value);
  }
  try {
    return JSON.parse(new TextDecoder().decode(await new Blob(parts).arrayBuffer()));
  } catch {
    throw new Fault(400, "invalid-json");
  }
}
function createGateway(deps = {}) {
  const net = deps.fetch || fetch, authorize = deps.authenticate || authenticate, makeDrive = deps.drive || drive;
  return { async fetch(request, env) {
    let cors = {}, stage = "request";
    try {
      const url = new URL(request.url), origin = request.headers.get("Origin"), allowed = origin === "https://appassets.androidplatform.net";
      if (origin) demand(allowed, 403, "origin-forbidden");
      if (allowed) cors = { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type, X-KBS-Session, X-KBS-Offset" };
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, ...cors, "Access-Control-Max-Age": "600" } });
      if (url.pathname === "/health" && request.method === "GET") return result({ service: "kbs-file-gateway", version: 4 }, 200, cors);
      demand(request.method === "POST" && ["/v1/status", "/v1/files/meta", "/v1/files/read", "/v1/uploads/start", "/v1/uploads/status", "/v1/uploads/chunk", "/v1/uploads/finish"].includes(url.pathname), 404, "not-found");
      stage = "configuration";
      config(env);
      stage = "authentication";
      const p = await authorize(request, env, net, (s) => {
        stage = s;
      }), d = makeDrive(env, net);
      stage = "request-body";
      const a = url.pathname === "/v1/uploads/chunk" ? { session: request.headers.get("X-KBS-Session"), offset: Number(request.headers.get("X-KBS-Offset")) } : await body(request);
      if (url.pathname === "/v1/status") {
        stage = "drive-root";
        const root = await d.meta(env.KBS_DRIVE_ROOT_ID);
        demand(!root.trashed && root.mimeType === "application/vnd.google-apps.folder", 503, "workspace-root-unavailable");
        return result({ connected: true, mode: "central", rootId: env.KBS_DRIVE_ROOT_ID }, 200, cors);
      }
      if (url.pathname.startsWith("/v1/files/")) {
        const { f, record } = await resolve(a.ref, p, d);
        if (url.pathname.endsWith("/meta")) return result({ status: 200, json: { id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, sha256Checksum: f.sha256Checksum, trashed: false, context: record?.context || null } }, 200, cors);
        rangeHeader(a.range, Number(f.size));
        const r2 = await d.call("files/" + f.id + "?alt=media", { headers: { Range: a.range } });
        demand(r2.status === 206 || r2.status === 200 && Number(f.size) <= 1048576, 502, "download-range-failed");
        const { start, end } = rangeHeader(a.range, Number(f.size));
        demand(Number(r2.headers.get("Content-Length")) === end - start + 1, 502, "incomplete-download");
        if (r2.status === 206) demand(r2.headers.get("Content-Range") === `bytes ${start}-${end}/${f.size}`, 502, "download-range-failed");
        return new Response(r2.body, { status: r2.status, headers: { ...headers, ...cors, "Content-Type": "application/octet-stream", "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${f.size}`, "Access-Control-Expose-Headers": "Content-Range" } });
      }
      if (url.pathname === "/v1/uploads/start") {
        const job2 = validUpload(a);
        demand(p.edit.includes(job2.context.section));
        const prior = await d.list("trashed = false and appProperties has { key='kbsMediaId' and value='" + quote(job2.id) + "' }");
        demand(prior.length < 2, 409, "duplicate-file-id");
        let uploadURL = "", driveId = "";
        if (prior.length) {
          const f = prior[0];
          await d.rooted(f);
          uploadMeta(f, job2, p);
          demand(f.appProperties?.kbsActor === p.uid || p.isOwner);
          driveId = f.id;
        } else {
          let parent = env.KBS_DRIVE_ROOT_ID;
          const root = await d.meta(parent);
          demand(!root.trashed && root.mimeType === "application/vnd.google-apps.folder", 503, "workspace-root-unavailable");
          for (const name of folders(job2.context)) parent = await d.folder(parent, name);
          const r2 = await d.call("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", { method: "POST", headers: { "Content-Type": "application/json", "X-Upload-Content-Type": job2.mime, "X-Upload-Content-Length": String(job2.size) }, body: JSON.stringify({ name: job2.name, mimeType: job2.mime, parents: [parent], appProperties: { kbsMediaId: job2.id, kbsSHA256: job2.sha256, kbsOwner: p.owner, kbsSection: job2.context.section, kbsActor: p.uid } }) });
          demand(r2.ok, 502, "upload-start-failed");
          uploadURL = r2.headers.get("Location");
          demand(sessionURL(uploadURL), 502, "invalid-drive-session");
        }
        const session = await seal({ ...job2, uid: p.uid, owner: p.owner, uploadURL, driveId, exp: Date.now() + 7 * 864e5 }, env.SESSION_KEY);
        return result({ status: 200, session, uploaded: !!driveId, driveId, offset: driveId ? job2.size : 0 }, 200, cors);
      }
      const job = await unseal(a.session, env.SESSION_KEY);
      validUpload(job);
      demand(job.uid === p.uid && job.owner === p.owner && p.edit.includes(job.context.section));
      if (url.pathname === "/v1/uploads/finish") {
        const f = await d.meta(job.driveId || a.driveId);
        await d.rooted(f);
        uploadMeta(f, job, p);
        demand(f.appProperties?.kbsActor === p.uid || p.isOwner);
        return result({ status: 200, json: { id: f.id, size: f.size, sha256Checksum: f.sha256Checksum, trashed: false } }, 200, cors);
      }
      if (job.driveId) {
        demand(url.pathname === "/v1/uploads/status", 409, "upload-already-complete");
        return result({ status: 200, json: { id: job.driveId } }, 200, cors);
      }
      demand(sessionURL(job.uploadURL), 403, "invalid-upload-session");
      let bytes, range;
      if (url.pathname === "/v1/uploads/chunk") {
        demand(request.headers.has("X-KBS-Offset"), 400, "invalid-offset");
        const reader = request.body?.getReader();
        demand(reader, 400, "invalid-chunk");
        let total = 0, parts = [];
        while (true) {
          const { value: value2, done } = await reader.read();
          if (done) break;
          total += value2.byteLength;
          if (total > 1048576) {
            await reader.cancel();
            throw new Fault(413, "chunk-too-large");
          }
          parts.push(value2);
        }
        bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
        demand(bytes.length > 0 && Number.isSafeInteger(a.offset) && a.offset >= 0 && a.offset + bytes.length <= job.size, 400, "invalid-offset");
        demand(a.offset % 262144 === 0 && (a.offset + bytes.length === job.size || bytes.length % 262144 === 0), 400, "invalid-chunk-alignment");
        range = `bytes ${a.offset}-${a.offset + bytes.length - 1}/${job.size}`;
      } else {
        range = "bytes */" + job.size;
      }
      const r = await d.call(job.uploadURL, { method: "PUT", headers: { "Content-Type": job.mime, "Content-Range": range }, body: bytes || new Uint8Array(0) });
      if (r.status === 404) throw new Fault(404, "upload-session-not-found");
      demand([200, 201, 308].includes(r.status), 502, "upload-failed");
      const value = googleValue(r);
      if (r.status !== 308) value.json = await r.json();
      delete value.location;
      return result(value, 200, cors);
    } catch (e) {
      const status = e instanceof Fault ? e.status : 503, code = e instanceof Fault ? e.code : "gateway-unavailable";
      if (status >= 500) {
        const kind = ["TypeError", "DataError", "OperationError", "InvalidAccessError", "NotSupportedError", "SyntaxError"].includes(e?.name) ? e.name : "Error";
        console.error(JSON.stringify({ event: "KBS_GATEWAY_ERROR", stage, code, status, kind }));
      }
      return result({ error: code }, status, cors);
    }
  } };
}
const worker = createGateway();
export {
  createGateway,
  worker as default
};
