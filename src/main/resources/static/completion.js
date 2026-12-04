/*
 * Code suggestions for the editor (setting "Code suggestions": off (default - a real interview gives you no autocomplete) / on Ctrl+Space only / as you type).
 *
 * HONEST SCOPE: this is a DICTIONARY-BASED HEURISTIC, not type-aware completion. There is no compiler behind it. It
 *   - guesses the receiver from the text before the dot (a known class such as Collectors, a method parameter or local variable
 *     with a declared type, or the result of an earlier .stream()/.map()/.mapToInt() in the same chain),
 *   - follows the chain using the "returns" field of each entry in completion/completions.json, and
 *   - lists that entry's members. Where the type is lost (e.g. after .map(...), whose result type it cannot infer) it falls back to
 *     "everything plausible", with the getters of the model classes used by the current question first.
 * It can be wrong, and it never knows about your own classes. The core below is pure (text in, suggestions out) so it can be unit-tested;
 * the CodeMirror glue is at the bottom.
 */
(() => {
'use strict';

let DICT = null, loading = null;

// ---------------------------------------------------------------------------------------------- dictionary
function prepare(d) {
  const types = d.types;
  for (const [n, t] of Object.entries(types)) { t.name = n; t.members.forEach(m => { m.since = m.since || 8; }); }
  const statics = new Set(Object.entries(types).filter(([, t]) => t.members.some(m => m.static)).map(([n]) => n));
  const models = Object.entries(types).filter(([, t]) => t.model).map(([n]) => n);
  return { aliases: d.aliases || {}, types, statics, models };
}
const tn = n => (DICT.aliases[n] || n);

/** Parse "Map<String, List<Employee>>" into {n, a}. "$0" = receiver's generic argument 0, "?" = unknown (null). */
function parseType(s, recv) {
  let i = 0;
  const ws = () => { while (s[i] === ' ') i++; };
  function one() {
    ws();
    if (s[i] === '?') { i++; return null; }
    if (s[i] === '$') { i++; let d = ''; while (/\d/.test(s[i] || '')) d += s[i++]; return (recv && recv.a && recv.a[+d]) || null; }
    let n = '';
    while (i < s.length && /[\w.\[\]]/.test(s[i])) n += s[i++];
    const a = [];
    if (s[i] === '<') { i++; do { a.push(one()); ws(); } while (s[i] === ',' && ++i); if (s[i] === '>') i++; }
    return n ? { n, a } : null;
  }
  return one();
}

function ownMembers(n, wantStatic) {
  const t = DICT.types[tn(n)];
  return t ? t.members.filter(m => !!m.static === wantStatic) : [];
}
function membersOf(n, wantStatic) {   // own + inherited
  const t = DICT.types[tn(n)];
  if (!t) return [];
  let out = ownMembers(n, wantStatic);
  if (!wantStatic) for (const e of t.extends || []) out = out.concat(membersOf(e, false));
  return out;
}
/**
 * The entry for a call. Several entries may share a name (plain + snippet variants): the first one decides the return type, but
 * "lambda" / "inner" are taken from whichever same-named entry defines them.
 */
function findMember(n, name, wantStatic) {
  const same = membersOf(n, wantStatic).filter(m => m.name === name);
  if (!same.length) return null;
  const merged = Object.assign({}, same[0]);
  for (const key of ['lambda', 'inner']) {
    const donor = same.find(m => m[key]);
    if (donor) merged[key] = donor[key];
  }
  merged.variants = same;   // overloads, for the parameter tooltip
  return merged;
}

// ---------------------------------------------------------------------------------------------- text scanning
/** Blank out comments and string/char literal contents (keeps every index and newline) so brackets inside them are ignored. */
function mask(s) {
  let out = '', i = 0;
  while (i < s.length) {
    const c = s[i], n = s[i + 1];
    if (c === '/' && n === '/') { while (i < s.length && s[i] !== '\n') { out += ' '; i++; } }
    else if (c === '/' && n === '*') {
      const e = s.indexOf('*/', i + 2), stop = e < 0 ? s.length : e + 2;
      while (i < stop) { out += s[i] === '\n' ? '\n' : ' '; i++; }
    } else if (c === '"' || c === "'") {
      out += c; i++;
      while (i < s.length && s[i] !== c && s[i] !== '\n') {
        if (s[i] === '\\' && i + 1 < s.length) { out += '  '; i += 2; } else { out += ' '; i++; }
      }
      if (i < s.length && s[i] === c) { out += c; i++; }
    } else { out += c; i++; }
  }
  return out;
}

function matchBack(t, i, open, close) {   // t[i] === close; returns the index of the matching open, or -1
  let depth = 0;
  for (; i >= 0; i--) {
    if (t[i] === close) depth++;
    else if (t[i] === open && --depth === 0) return i;
  }
  return -1;
}
const skipWsBack = (t, i) => { while (i >= 0 && /\s/.test(t[i])) i--; return i; };

/** The call chain that ends just before t[end] (a '.'), e.g. "a.stream().map(x)" -> [{name:a},{name:stream,call},{name:map,call}]. */
function chainBefore(t, end) {
  const segs = [];
  let i = end - 1;
  for (;;) {
    i = skipWsBack(t, i);
    let call = false, args = '';
    if (t[i] === ')') {
      const o = matchBack(t, i, '(', ')');
      if (o < 0) return segs.length ? segs : null;
      args = t.slice(o + 1, i); i = skipWsBack(t, o - 1); call = true;
    }
    let j = i;
    while (j >= 0 && /[\w$]/.test(t[j])) j--;
    const name = t.slice(j + 1, i + 1);
    if (!name || /^\d/.test(name)) return segs.length ? segs : null;   // "(expr)." or a number literal
    segs.unshift({ name, call, args });
    let m = skipWsBack(t, j);
    if (t[m] === '>') { const o = matchBack(t, m, '<', '>'); if (o >= 0) m = skipWsBack(t, o - 1); }   // Foo.<A,B>bar()
    if (t[m] === '.') { i = m - 1; continue; }
    return segs;
  }
}

/** Indexes of the '(' that are still open at t[upto], innermost first. */
function openCalls(t, upto) {
  const st = [];
  for (let i = 0; i < upto; i++) { if (t[i] === '(') st.push(i); else if (t[i] === ')') st.pop(); }
  return st.reverse();
}

// ---------------------------------------------------------------------------------------------- scope: locals, params, lambdas
const TYPE = String.raw`(?:[A-Z][\w.]*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?(?:\[\])*|(?:int|long|double|boolean|char|byte|short|float)(?:\[\])*)`;
const DECL = new RegExp(String.raw`(?:^|[\s(,;{])(` + TYPE + String.raw`)\s+([a-z_$][\w$]*)\s*(?=[=;:,)])`, 'g');
const VAR = /\bvar\s+([a-z_$][\w$]*)\s*=\s*/g;
const LAM1 = /([A-Za-z_$][\w$]*)\s*->/g;
const LAMN = /\(([^()]*)\)\s*->/g;

function scopeOf(text) {
  const S = { text, decls: [], lambdas: [] };
  let m;
  DECL.lastIndex = 0;
  while ((m = DECL.exec(text))) S.decls.push({ name: m[2], type: m[1], pos: m.index + m[0].length });
  VAR.lastIndex = 0;
  while ((m = VAR.exec(text))) S.decls.push({ name: m[1], type: null, init: m.index + m[0].length, pos: m.index });
  LAM1.lastIndex = 0;
  while ((m = LAM1.exec(text))) S.lambdas.push({ names: [m[1]], arrow: m.index + m[0].length - 2 });
  LAMN.lastIndex = 0;
  while ((m = LAMN.exec(text))) {
    const names = m[1].split(',').map(p => p.trim().split(/\s+/).pop()).filter(Boolean);
    if (names.length) S.lambdas.push({ names, arrow: m.index + m[0].length - 2 });
  }
  return S;
}

/** Type of a variable visible at offset `off`: a type, null (a variable of unknown type) or undefined (not a variable). */
function typeOfName(name, off, S) {
  let best = null;
  for (const l of S.lambdas) {
    const i = l.names.indexOf(name);
    if (i >= 0 && l.arrow < off && (!best || l.arrow > best.pos)) best = { kind: 'lambda', l, i, pos: l.arrow };
  }
  for (const d of S.decls) {
    if (d.name === name && d.pos < off && (!best || d.pos > best.pos)) best = { kind: 'decl', d, pos: d.pos };
  }
  if (!best) return undefined;
  if (best.kind === 'lambda') return lambdaParamType(best.l, best.i, S);
  if (best.d.type) return parseType(best.d.type);
  if (best.d.init != null) {   // var x = <chain>;
    let semi = S.text.indexOf(';', best.d.init);
    if (semi < 0) semi = S.text.length;
    const r = resolveChain(chainBefore(S.text, semi), semi, S);
    return r.type || null;
  }
  return null;
}

function lambdaParamType(l, idx, S) {
  const frames = openCalls(S.text, l.arrow);
  if (!frames.length) return null;
  const f = frameInfo(frames[0], S);
  const spec = f && f.member && f.member.lambda && f.member.lambda[idx];
  if (!spec) return null;
  if (spec === '$elem') return elemFromOuter(frames.slice(1), S);   // Collectors.* / Comparator.comparing*: ask the stream call around us
  return parseType(spec, f.recv);
}

function elemFromOuter(frames, S) {
  for (const p of frames) {
    const f = frameInfo(p, S);
    if (f && f.member && f.member.inner) return parseType(f.member.inner, f.recv);
  }
  return null;
}

/** For the '(' at index p: the called method name, its dictionary entry (if the receiver could be resolved) and the receiver type. */
function frameInfo(p, S) {
  const t = S.text;
  const i = skipWsBack(t, p - 1);
  let j = i;
  while (j >= 0 && /[\w$]/.test(t[j])) j--;
  const name = t.slice(j + 1, i + 1);
  if (!name) return null;
  let k = skipWsBack(t, j);
  if (t[k] === '>') { const o = matchBack(t, k, '<', '>'); if (o >= 0) k = skipWsBack(t, o - 1); }
  if (t[k] !== '.') return { name, member: null, recv: null };
  const r = resolveChain(chainBefore(t, k), k, S);
  if (r.staticName) return { name, member: findMember(r.staticName, name, true), recv: null };
  return { name, member: r.type ? findMember(r.type.n, name, false) : null, recv: r.type };
}

/** Walk a chain of segments. Result: {type} (a parsed type, or null = unknown) or {staticName} (a class used statically). */
function resolveChain(segs, off, S) {
  if (!segs || !segs.length || segs[0].call) return { type: null };
  let cur;
  const t0 = typeOfName(segs[0].name, off, S);
  if (t0 !== undefined) cur = { type: t0 };
  else if (DICT.types[tn(segs[0].name)] && (DICT.statics.has(tn(segs[0].name)) || DICT.types[tn(segs[0].name)].model)) cur = { staticName: tn(segs[0].name) };
  else return { type: null };
  for (let i = 1; i < segs.length; i++) {
    const s = segs[i];
    if (cur.staticName) {
      if (!s.call) {
        const nested = cur.staticName + '.' + s.name;
        if (DICT.types[nested]) { cur = { staticName: nested }; continue; }
        return { type: null };
      }
      const m = findMember(cur.staticName, s.name, true);
      cur = { type: (cur.staticName === 'Arrays' && s.name === 'stream' && arraysStream(s.args, off, S)) || (m ? parseType(m.returns) : null) };
    } else if (cur.type) {
      if (!s.call) return { type: null };
      const m = findMember(cur.type.n, s.name, false);
      cur = { type: m ? parseType(m.returns, cur.type) : null };
    } else return { type: null };
  }
  return cur;
}

/** Arrays.stream(x): the element type decides between IntStream/LongStream/DoubleStream and Stream<T>. */
function arraysStream(args, off, S) {
  const a = args.trim();
  let t = null;
  if (/^[\w$]+$/.test(a)) t = typeOfName(a, off, S);
  else if (/\.split\s*\(/.test(a)) t = { n: 'String[]', a: [] };
  if (!t || !t.n.endsWith('[]')) return null;
  const base = t.n.slice(0, -2);
  if (base === 'int') return { n: 'IntStream', a: [] };
  if (base === 'long') return { n: 'LongStream', a: [] };
  if (base === 'double') return { n: 'DoubleStream', a: [] };
  return { n: 'Stream', a: [{ n: base, a: [] }] };
}

// ---------------------------------------------------------------------------------------------- user-defined classes
const MODS = /\b(?:public|private|protected|static|final|abstract|synchronized|default|native)\b\s*/g;
const TYPECH = String.raw`[\w.<>\[\], ?]+?`;

/** Types declared in the editor text (class/record/interface/enum) become dictionary entries, so `p.` completes their fields and methods. */
function syncUserTypes(text) {
  for (const [n, t] of Object.entries(DICT.types)) if (t.user) { delete DICT.types[n]; DICT.statics.delete(n); }
  const decl = /\b(class|record|interface|enum)\s+([A-Z][\w$]*)\s*(?:<[^>{]*>)?\s*(\([^)]*\))?[^{;]*\{/g;
  let m;
  while ((m = decl.exec(text))) {
    const open = m.index + m[0].length - 1;
    let depth = 0, body = '';
    for (let i = open + 1; i < text.length; i++) {   // keep only the class's own level: nested blocks (method bodies, lambdas) are blanked
      const c = text[i];
      if (c === '}' && depth === 0) break;
      if (c === '{') { body += depth === 0 ? '{' : ' '; depth++; }
      else if (c === '}') { depth--; body += ' '; }
      else body += depth > 0 && c !== '\n' ? ' ' : c;
    }
    const members = [];
    const add = (name, type, args, isStatic, kind) => members.push({ name, static: isStatic, returns: type, since: 8,
      sig: kind === 'field' ? `${name}: ${type}` : `${name}(${args}) → ${type}`, desc: kind === 'field' ? 'field of ' + m[2] : kind === 'record' ? 'record component' : 'method of ' + m[2] });
    for (const comp of (m[3] || '').slice(1, -1).split(',').map(s => s.trim()).filter(Boolean)) {   // record Point(int x, int y) -> x(), y()
      const p = comp.split(/\s+/); if (p.length >= 2) add(p[p.length - 1], p.slice(0, -1).join(' '), '', false, 'record');
    }
    let k;
    const meth = new RegExp(`(${TYPECH})\\s+([a-zA-Z_$][\\w$]*)\\s*\\(([^()]*)\\)\\s*(?:throws\\s+[\\w.,\\s]+)?[{;]`, 'g');
    while ((k = meth.exec(body))) {
      const isStatic = /\bstatic\b/.test(k[1]), type = k[1].replace(MODS, '').trim();
      if (type && !/^(?:new|return|else)$/.test(type)) add(k[2], type, k[3].trim(), isStatic, 'method');
    }
    const fld = new RegExp(`(${TYPECH})\\s+([a-zA-Z_$][\\w$]*)\\s*(?:=[^;]*)?;`, 'g');
    while ((k = fld.exec(body))) {
      const isStatic = /\bstatic\b/.test(k[1]), type = k[1].replace(MODS, '').trim();
      if (type && !/^(?:return|new|else)$/.test(type)) add(k[2], type, '', isStatic, 'field');
    }
    DICT.types[m[2]] = { name: m[2], extends: [], members, user: true };
    DICT.statics.delete(m[2]);
    if (members.some(x => x.static)) DICT.statics.add(m[2]);
    decl.lastIndex = Math.max(decl.lastIndex, open + 1);
  }
}

// ---------------------------------------------------------------------------------------------- suggestions (pure core)
const KEYWORDS = ['return', 'new', 'null', 'true', 'false', 'for', 'if', 'else'];

function memberItem(m, extra) {
  return Object.assign({ text: m.name, label: m.label || m.name, member: m, sig: m.sig, desc: m.desc, snippet: m.snippet || null }, extra);
}

const matches = (it, p) => it.text.toLowerCase().startsWith(p) || !!it.short && it.short.toLowerCase().startsWith(p);

function dedupeByName(list) {
  const seen = new Set();
  return list.filter(it => (seen.has(it.text + '|' + it.label) ? false : seen.add(it.text + '|' + it.label)));
}

function anyMembers(level, models) {
  const out = [];
  for (const m of models) for (const mem of ownMembers(m, false)) out.push(memberItem(mem, { guess: true }));
  for (const [n, t] of Object.entries(DICT.types)) {
    if (t.model) continue;
    for (const mem of membersOf(n, false)) if (mem.since <= level) out.push(memberItem(mem, { guess: true }));
  }
  return dedupeByName(out);
}

function plainItems(S, level, models) {
  const names = new Map();
  for (const d of S.decls) if (!names.has(d.name)) names.set(d.name, { text: d.name, label: d.name, sig: d.type || 'var', desc: 'local variable / parameter', plain: true });
  for (const l of S.lambdas) for (const n of l.names) if (!names.has(n)) names.set(n, { text: n, label: n, sig: 'lambda parameter', desc: 'lambda parameter', plain: true });
  const items = [...names.values()];
  for (const [n, t] of Object.entries(DICT.types)) {   // every known class/interface, plus the ones declared in the editor
    if (n.includes('.') || t.model) continue;
    items.push({ text: n, label: n, sig: t.user ? 'class (yours)' : 'class', desc: DICT.statics.has(n) ? 'static members: ' + n + '.…' : 'type', plain: true });
  }
  for (const n of models) items.push({ text: n, label: n, sig: 'class', desc: 'given model class', plain: true });
  for (const k of KEYWORDS) items.push({ text: k, label: k, sig: 'keyword', desc: '', plain: true });
  return items;
}

// ---------------------------------------------------------------------------------------------- argument positions
/** What a parameter (as written in a "sig") accepts, or null when nothing useful can be said (strings, values, ...). */
function kindOf(p) {
  if (/Collector|downstream|^c[12]$/.test(p)) return 'collector';
  if (/Supplier|mapFactory/.test(p)) return 'supplier';
  if (/Comparator/.test(p)) return 'comparator';
  if (/Predicate|predicate/.test(p)) return 'predicate';
  if (/BinaryOperator|BiFunction|BiConsumer|mergeFn|merger|accumulator|combiner|^op$/.test(p)) return 'binary';
  if (/Function|UnaryOperator|Consumer|keyFn|valueFn|^[kv]$|classifier|mapper|keyExtractor|finisher/.test(p)) return 'function';
  return null;
}

function paramsOf(sig, name) {
  const k = sig.indexOf(name + '(');
  if (k < 0) return [];
  const out = [''];
  let depth = 0;
  for (const c of sig.slice(k + name.length + 1)) {
    if (c === ')' && !depth) break;
    if (c === '<' || c === '(') depth++; else if (c === '>' || c === ')') depth--;
    if (c === ',' && !depth) out.push(''); else out[out.length - 1] += c;
  }
  return out.map(x => x.trim());
}

/**
 * Suggestions for the start of a method argument, based on what that parameter accepts. They name the kind of thing to write
 * ("Employee::", "e -> ", "Collectors.counting") and never a finished answer. null = not such a position.
 */
function argItems(text, t, S, level, models) {
  const frames = openCalls(text, t + 1);
  if (!frames.length) return null;
  let idx = 0, depth = 0;
  for (let i = frames[0] + 1; i <= t; i++) {
    if ('([{'.includes(text[i])) depth++;
    else if (')]}'.includes(text[i])) depth--;
    else if (text[i] === ',' && !depth) idx++;
  }
  const f = frameInfo(frames[0], S);
  if (!f || !f.member) return null;
  const params = (f.member.variants || [f.member]).filter(m => m.since <= level).map(m => paramsOf(m.sig, f.name)[idx]).filter(Boolean);
  const spec = f.member.lambda && f.member.lambda[0];
  const elem = spec === '$elem' ? elemFromOuter(frames.slice(1), S) : spec ? parseType(spec, f.recv) : elemFromOuter(frames, S);
  const type = (elem && elem.n) || models[0] || null;
  const v = type ? type.split('.').pop()[0].toLowerCase() : 'x';
  const plain = (text, desc) => ({ text, label: text, sig: '', desc, plain: true });
  const statics = (cls, names) => ownMembers(cls, true).filter(m => m.since <= level && (!names || names.includes(m.name)))
    .map(m => ({ text: cls + '.' + m.name, label: cls + '.' + m.name, short: m.name, member: m, sig: m.sig, desc: m.desc, snippet: null }));
  const lambda = plain(v + ' -> ', 'write a lambda');
  const ref = type ? [plain(type + '::', 'method reference: pick the method yourself')] : [];
  const items = [];
  for (const p of params) {
    const kind = kindOf(p);
    if (kind === 'function') {
      items.push(lambda, ...ref);
      if (!/^To|finisher/.test(p)) items.push(...statics('Function', ['identity']));
    } else if (kind === 'predicate') items.push(lambda, ...ref);
    else if (kind === 'binary') items.push(plain('(a, b) -> ', 'write a two-argument lambda'), plain('Integer::', 'method reference'), plain('Double::', 'method reference'), plain('BinaryOperator.', 'minBy / maxBy'));
    else if (kind === 'comparator') {
      items.push(...statics('Comparator', ['comparing', 'comparingInt', 'comparingLong', 'comparingDouble', 'naturalOrder', 'reverseOrder']));
      if (type === 'Map.Entry' || type === 'Entry') items.push(...statics('Map.Entry'));
      items.push(plain('(a, b) -> ', 'write a comparator lambda'));
    } else if (kind === 'collector') items.push(...statics('Collectors'));
    else if (kind === 'supplier') {
      const maps = ['HashMap', 'LinkedHashMap', 'TreeMap'], colls = ['ArrayList', 'LinkedList', 'HashSet', 'LinkedHashSet', 'TreeSet'];
      for (const c of /map/i.test(p) ? maps : f.name === 'toCollection' ? colls : colls.concat(maps)) items.push(plain(c + '::new', 'constructor reference (Supplier)'));
    }
  }
  return items.length ? dedupeByName(items) : null;
}

/**
 * @param before   all editor text before the cursor (header included - the method signature gives the parameter types)
 * @param level    Java language level (8, 17, ...): members with a larger "since" are hidden
 * @param explicit true when the user pressed Ctrl+Space (then identifier suggestions are allowed with an empty prefix)
 * @return {{start:number, prefix:string, items:object[]}} start = index in `before` where the replaced word begins
 */
function suggestAt(before, level, explicit) {
  let s = before.length;
  while (s > 0 && /[\w$]/.test(before[s - 1])) s--;
  const prefix = before.slice(s);
  const text = mask(before.slice(0, s));
  syncUserTypes(text);
  const S = scopeOf(text);
  const models = DICT.models.filter(m => new RegExp('\\b' + m + '\\b').test(before));
  const t = skipWsBack(text, text.length - 1);
  let items;

  if (text[t] === '.' && text[t - 1] !== '.') {
    const segs = chainBefore(text, t);
    if (!segs) items = [];
    else {
      const r = resolveChain(segs, t, S);
      if (r.staticName) {
        items = ownMembers(r.staticName, true).map(m => memberItem(m));
        for (const n of Object.keys(DICT.types)) if (n.startsWith(r.staticName + '.')) items.push({ text: n.slice(r.staticName.length + 1), label: n.slice(r.staticName.length + 1), sig: 'nested type', desc: n, plain: true });
      } else if (r.type && DICT.types[tn(r.type.n)]) items = membersOf(r.type.n, false).map(m => memberItem(m));
      else if (r.type) items = [];                               // a known type with nothing in the dictionary (int, Collector, ...)
      else items = anyMembers(level, models);                    // lost track of the type
    }
  } else if (text[t] === ':' && text[t - 1] === ':') {         // Employee::<getter>
    const m = /([\w.]+)\s*::\s*$/.exec(text);
    const name = m && tn(m[1].split('.').pop());
    const known = name && DICT.types[name];
    items = known ? ownMembers(name, false).map(x => memberItem(x, { refOnly: true }))
                  : (m && typeOfName(m[1], text.length, S) ? membersOf(typeOfName(m[1], text.length, S).n, false).map(x => memberItem(x, { refOnly: true })) : []);
  } else {
    // at the start of an argument the fitting kinds are offered even before anything is typed
    items = (text[t] === '(' || text[t] === ',') && argItems(text, t, S, level, models);
    const pre = prefix.toLowerCase();
    if (items && prefix) items = items.concat(plainItems(S, level, models).filter(it => /parameter$/.test(it.desc)));   // your own variables, once typed
    // nothing fitting matches what was typed (e.g. a class name): fall back to all identifiers
    if (!items || !items.some(it => matches(it, pre))) items = prefix || explicit ? plainItems(S, level, models) : [];
  }

  const p = prefix.toLowerCase();
  items = items.filter(it => (it.member ? it.member.since : 8) <= level && matches(it, p) && !(it.plain && it.text === prefix));
  return { start: s, prefix, items };
}

/** The dictionary/user-class entry for the method called `word` at the end of `before` (text up to the word), or null. */
function docFor(before, word, full) {
  syncUserTypes(mask(full));
  const text = mask(before), S = scopeOf(text);
  const t = skipWsBack(text, text.length - 1);
  if (text[t] === '.' && text[t - 1] !== '.') {
    const segs = chainBefore(text, t);
    if (!segs) return null;
    const r = resolveChain(segs, t, S);
    return r.staticName ? findMember(r.staticName, word, true) : r.type ? findMember(r.type.n, word, false) : null;
  }
  if (text[t] === ':' && text[t - 1] === ':') {
    const m = /([\w.]+)\s*::\s*$/.exec(text);
    const name = m && tn(m[1].split('.').pop());
    return name && DICT.types[name] ? findMember(name, word, false) : null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------- CodeMirror glue
function install(CM) {
  const esc = x => String(x).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  let opts = null, snip = null;

  function load() {
    if (!loading) loading = fetch('/api/completions').then(r => r.json()).then(d => { DICT = prepare(d); }).catch(() => { loading = null; });
    return loading;
  }

  function hintFn(cm) {
    if (!DICT || opts.mode() === 'off') return null;
    const cur = cm.getCursor('from'), end = cm.getCursor('to');   // a selected snippet placeholder is replaced as a whole
    const r = suggestAt(cm.getRange({ line: 0, ch: 0 }, cur), opts.level(), cm.state.jstExplicit);
    if (!r.items.length) return null;
    if (!opts.fill()) {   // no parameter filling: drop the snippet and collapse same-named snippet variants (toMap x3) into one plain entry
      const seen = new Set();
      r.items = r.items.filter(it => { if (!it.snippet) return true; if (seen.has(it.text)) return false; seen.add(it.text); return true; });
      r.items.forEach(it => { if (it.snippet) { it.snippet = null; it.label = it.text; } });
    }
    const from = { line: cur.line, ch: cur.ch - r.prefix.length };
    r.items.forEach(it => { it.render = renderItem; it.hint = pick; it.displayText = it.label; });
    return { list: r.items, from, to: end };
  }
  hintFn.supportsSelection = true;

  // Hover docs: signature + description of the method under the mouse (library or declared in the editor).
  let tipEl = null, timer = null;
  function hideTip() { clearTimeout(timer); if (tipEl) { tipEl.remove(); tipEl = null; } }
  // What a lambda / method reference must look like for each functional-interface parameter (T = the stream's element type).
  const FI = {
    Predicate: 'T → boolean', BiPredicate: '(T, U) → boolean', IntPredicate: 'int → boolean', LongPredicate: 'long → boolean', DoublePredicate: 'double → boolean',
    Function: 'T → R', BiFunction: '(T, U) → R', UnaryOperator: 'T → T', BinaryOperator: '(T, T) → T',
    IntFunction: 'int → R', LongFunction: 'long → R', DoubleFunction: 'double → R',
    ToIntFunction: 'T → int', ToLongFunction: 'T → long', ToDoubleFunction: 'T → double',
    IntUnaryOperator: 'int → int', LongUnaryOperator: 'long → long', DoubleUnaryOperator: 'double → double',
    IntBinaryOperator: '(int, int) → int', LongBinaryOperator: '(long, long) → long', DoubleBinaryOperator: '(double, double) → double',
    IntToLongFunction: 'int → long', IntToDoubleFunction: 'int → double',
    Consumer: 'T → void', BiConsumer: '(T, U) → void', IntConsumer: 'int → void', LongConsumer: 'long → void', DoubleConsumer: 'double → void',
    Supplier: '() → T', IntSupplier: '() → int', DoubleSupplier: '() → double', Runnable: '() → void',
    Comparator: '(T, T) → int  (negative, 0, positive) or Comparator.comparing(keyFn)',
    Collector: 'a Collectors.xxx(…) call'
  };
  function paramHelp(sigs) {
    const seen = new Set();
    for (const s of sigs) for (const t of (s.split('→')[0].match(/\b[A-Z]\w*/g) || [])) if (FI[t]) seen.add(t);
    return [...seen].map(t => '<div class="jst-desc"><b>' + t + '</b> = ' + esc(FI[t]) + '</div>').join('');
  }
  function hoverTip(cm, e) {
    hideTip();
    if (!DICT || !opts || opts.mode() === 'off') return;
    timer = setTimeout(() => {
      const pos = cm.coordsChar({ left: e.clientX, top: e.clientY }, 'window');
      if (pos.outside) return;
      const w = cm.findWordAt(pos), from = CM.cmpPos(w.anchor, w.head) < 0 ? w.anchor : w.head;
      const word = cm.getRange(w.anchor, w.head);
      if (!/^[A-Za-z_$][\w$]*$/.test(word)) return;
      const m = docFor(cm.getRange({ line: 0, ch: 0 }, from), word, cm.getValue());
      if (!m) return;
      const sigs = [...new Map((m.variants || [m]).reverse().map(v => [v.sig.split('→')[0], v.sig])).values()].reverse();   // one line per parameter list (snippet variants only differ in return type)
      tipEl = document.createElement('div');
      tipEl.className = 'jst-param';
      tipEl.innerHTML = sigs.map(x => '<div class="jst-sig">' + esc(x) + '</div>').join('') + paramHelp(sigs) + (m.desc ? '<div class="jst-desc">' + esc(m.desc) + '</div>' : '');
      document.body.appendChild(tipEl);
      const c = cm.charCoords(from, 'window'), box = tipEl.getBoundingClientRect();
      const below = c.bottom + 4, top = below + box.height <= innerHeight - 8 ? below : c.top - box.height - 4;   // flip above near the bottom
      tipEl.style.left = Math.max(8, Math.min(c.left, innerWidth - box.width - 8)) + 'px';
      tipEl.style.top = Math.max(8, top) + 'px';
    }, 300);
  }

  function renderItem(el, data, it) {
    el.className += ' jst-hint' + (it.guess ? ' jst-guess' : '');
    el.innerHTML = '<div class="jst-top"><span class="jst-name">' + esc(it.label) + '</span><span class="jst-sig">' + esc(it.sig || '') + '</span></div>'
      + (it.desc ? '<div class="jst-desc">' + esc(it.desc) + (it.snippet ? ' · snippet' : '') + '</div>' : '');
  }

  function pick(cm, data, it) {
    const from = data.from, to = data.to;
    if (it.plain || it.refOnly) {
      cm.replaceRange(it.text, from, to);
      if (it.text.endsWith('::') && opts.mode() === 'auto') setTimeout(() => Completion.trigger(cm, false), 0);
      return;
    }
    if (it.snippet) { insertSnippet(cm, from, to, it.snippet); return; }
    const sig = it.member.sig, k = sig.indexOf(it.text + '(');
    const hasArgs = k >= 0 && sig[k + it.text.length + 1] !== ')';
    const next = cm.getRange(to, { line: to.line, ch: to.ch + 1 });
    if (next === '(') { cm.replaceRange(it.text, from, to); return; }
    cm.replaceRange(it.text + '()', from, to);
    if (!hasArgs) return;
    cm.setCursor({ line: from.line, ch: from.ch + it.text.length + 1 });
    if (opts.mode() === 'auto') setTimeout(() => Completion.trigger(cm, false), 0);   // show what the new argument accepts
  }

  // ---- tiny snippet engine: ${1:placeholder} tab stops, ${0} = final cursor. Tab jumps to the next stop, Esc leaves.
  function insertSnippet(cm, from, to, tpl) {
    let text = '', last = 0, m;
    const stops = [], re = /\$\{(\d+)(?::([^}]*))?\}/g;
    while ((m = re.exec(tpl))) {
      text += tpl.slice(last, m.index);
      const ph = m[2] || '';
      stops.push({ n: +m[1], start: text.length, len: ph.length });
      text += ph; last = re.lastIndex;
    }
    text += tpl.slice(last);
    clearSnippet();
    cm.operation(() => {
      cm.replaceRange(text, from, to);
      const base = cm.indexFromPos(from);
      const pos = i => cm.posFromIndex(base + i);
      const order = stops.slice().sort((a, b) => (a.n || 99) - (b.n || 99));
      const mk = { className: 'jst-stop', clearWhenEmpty: false, inclusiveLeft: true, inclusiveRight: true };
      snip = { i: 0, end: pos(text.length), whole: cm.markText(pos(0), pos(text.length), { clearWhenEmpty: false, inclusiveRight: true }),
               marks: order.map(s => ({ n: s.n, mark: s.len ? cm.markText(pos(s.start), pos(s.start + s.len), mk) : null, at: pos(s.start) })) };
      const first = snip.marks.find(x => x.n !== 0);
      if (first) selectStop(cm, first); else { clearSnippet(); cm.setCursor(pos(text.length)); }
    });
  }
  function selectStop(cm, st) {
    const r = st.mark && st.mark.find();
    if (r) cm.setSelection(r.from, r.to); else cm.setCursor(st.at);
  }
  function clearSnippet() {
    if (!snip) return;
    snip.marks.forEach(x => x.mark && x.mark.clear());
    snip.whole.clear(); snip = null;
  }
  /** Tab handler: returns true when it moved to the next tab stop. */
  function nextStop(cm) {
    if (!snip) return false;
    const stops = snip.marks.filter(x => x.n !== 0);
    snip.i++;
    if (snip.i < stops.length) { selectStop(cm, stops[snip.i]); return true; }
    const fin = snip.marks.find(x => x.n === 0);
    const end = fin ? fin.at : snip.end;
    clearSnippet(); cm.setCursor(end);
    return true;
  }

  return {
    /** opts: {mode():'off'|'manual'|'auto', level():int, inBody(pos):bool} */
    init(cm, o) {
      opts = o;
      load();
      const wrap = cm.getWrapperElement();
      wrap.addEventListener('mousemove', e => hoverTip(cm, e));
      wrap.addEventListener('mouseleave', hideTip);
      cm.on('keydown', hideTip); cm.on('scroll', hideTip);
      cm.on('inputRead', (c, ch) => {
        if (opts.mode() !== 'auto' || ch.text.length !== 1 || !/[\w$.]/.test(ch.text[0]) || !opts.inBody(c.getCursor())) return;
        if (ch.text[0] === '.' || !c.state.completionActive) Completion.trigger(c, false);   // an open popup re-filters itself while typing
      });
      // "(" and "," do not reach inputRead (bracket auto-closing eats them), so argument suggestions are triggered here
      cm.on('keypress', (c, e) => {
        if (opts.mode() !== 'auto' || !/^[(, ]$/.test(e.key)) return;
        setTimeout(() => {
          const cur = c.getCursor();
          if (!c.state.completionActive && /[(,]\s*$/.test(c.getLine(cur.line).slice(0, cur.ch))) Completion.trigger(c, false);
        }, 0);
      });
      cm.on('cursorActivity', c => {
        if (!snip) return;
        const w = snip.whole.find(), cur = c.getCursor();
        if (!w || CM.cmpPos(cur, w.from) < 0 || CM.cmpPos(cur, w.to) > 0) clearSnippet();
      });
    },
    trigger(cm, explicit) {
      if (!opts || opts.mode() === 'off' || !opts.inBody(cm.getCursor())) return CM.Pass;
      if (!DICT) { load().then(() => Completion.trigger(cm, explicit)); return undefined; }
      cm.state.jstExplicit = !!explicit;
      const cur = cm.getCursor(), extraKeys = {};
      if (!explicit && /[(,]\s*$/.test(cm.getLine(cur.line).slice(0, cur.ch))) {
        // nobody asked for this popup: Enter stays a line break until the user has moved through the list
        let moved = false;
        extraKeys.Up = (c, h) => { moved = true; h.moveFocus(-1); };
        extraKeys.Down = (c, h) => { moved = true; h.moveFocus(1); };
        extraKeys.Enter = (c, h) => {
          if (moved || /[\w$]$/.test(c.getLine(c.getCursor().line).slice(0, c.getCursor().ch))) return h.pick();
          h.close(); return CM.Pass;
        };
      }
      cm.showHint({ hint: hintFn, completeSingle: false, alignWithWord: true, closeCharacters: /[\s()\[\]{};:>,]/, extraKeys });
      return undefined;
    },
    /** Call from the Tab key: true = a snippet tab stop was used (do not indent). */
    tab(cm) { return nextStop(cm); },
    /** Esc / setting turned off. */
    reset(cm) { clearSnippet(); hideTip(); if (cm.closeHint) cm.closeHint(); },
  };
}

// ---------------------------------------------------------------------------------------------- exports
const core = { setDictionary: d => { DICT = prepare(d); }, suggestAt, docFor, mask };
if (typeof module !== 'undefined' && module.exports) module.exports = core;
else if (typeof window !== 'undefined') window.Completion = Object.assign(install(window.CodeMirror), { _core: core });
})();
