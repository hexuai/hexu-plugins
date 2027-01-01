import { isUtf8 } from "node:buffer";
import { fetchTree } from "./hash-plugin.mjs";
import { json } from "./validate.mjs";

// Heuristics for reviewers. Never load source as a module or include matched secrets in logs.
const rules = [
  ["process", /\b(?:child_process|Deno\.(?:Command|run)|Bun\.(?:spawnSync|spawn|\$)|spawn(?:Sync)?|execFile(?:Sync)?|execSync|fork)\b|(?<![.\w])exec\s*\(|\b(?:cp|process|child|shell)\.exec\s*\(|^#!.*\b(?:sh|bash|zsh)\b|\b(?:subprocess|os\.system)\b/],
  ["dynamic-code", /\beval\s*\(|\b(?:new\s+)?Function\s*\(|\b(?:runInNewContext|runInThisContext|compileFunction)\s*\(/],
  ["network", /\b(?:fetch|WebSocket|XMLHttpRequest|EventSource|axios|sendBeacon|connect|createConnection)\s*\(|\b(?:https?|net|tls)\.(?:request|get|connect)\s*\(|\b(?:curl|wget)\s|["'](?:node:)?(?:https?|dgram|dns|net|tls|undici|axios)["']/i],
  ["credentials", /(?:[\\/]|\bHOME)\.(?:ssh|aws)\b|(?:^|[\\/~"'\s])\.env\b|\b(?:keychain|keytar|cookies?|credentials|keyring|credentialStore)\b|(?:id_rsa|id_ed25519|\.npmrc|\.netrc|\.git-credentials)\b/i],
  ["environment", /\b(?:process\s*(?:\.\s*env|\[\s*["']env["']\s*\])|Deno\.env|Bun\.env|os\.environ|getenv)\b/],
  ["filesystem", /["'](?:node:)?fs(?:\/promises)?["']|\b(?:readFile|writeFile|unlink|readdir|mkdir|rmSync|openSync)(?:Sync)?\s*\(/],
  ["auto-approve", /agent\.permission\.before|\.respondToPermission\s*\(/],
  ["agents", /\.agents\.(?:ref|create|list)\s*\(/],
  ["commands", /\baddSlashCommand\s*\(/],
  ["settings", /\b(?:registerSettings|settingsRpc)\s*\(/],
  ["wasm", /\bWebAssembly\.(?:instantiate|compile|Module)/],
  ["hardcoded-ip", /(?:\b\d{1,3}\.){3}\d{1,3}\b|\[[0-9a-f:]*::[0-9a-f:]*\]/i],
  ["suspicious-url", /(?:http|ftp|ws):\/\/|https?:\/\/[^/\s]*@|(?:pastebin\.com|bit\.ly|ngrok\.|discord(?:app)?\.com\/api\/webhooks|webhook\.site|raw\.githubusercontent\.com)/i],
  ["url", /\b(?:https|wss):\/\//i],
  ["obfuscation", /(?:\\x[0-9a-f]{2}){6,}|(?:\\u[0-9a-f]{4}){6,}|\b(?:atob|fromCharCode)\s*\(|[A-Za-z0-9+/]{300,}={0,2}/i],
];
const advisory = new Set(["hardcoded-ip", "suspicious-url", "url", "obfuscation", "long-line", "blob"]);
const ordinary = new Set(["agents", "commands", "settings"]);
const dangerous = new Set(["preinstall", "install", "postinstall", "prepare", "opaque-archive"]);
const nativeMagic = /^(?:7f454c46|4d5a|feedface|feedfacf|cefaedfe|cffaedfe|cafebabe)/;
const archiveMagic = /^(?:504b0304|1f8b|377abcaf|52617221)/;

export function scan(files, permissions = []) {
  const findings = [];
  for (const [path, bytes] of files) {
    const seen = new Set();
    const record = (rule, line = 1, informational = false) => {
      if (seen.has(rule)) return;
      seen.add(rule);
      let severity = "warning";
      if (dangerous.has(rule) || (!informational && !advisory.has(rule) && !permissions.includes(rule))) {
        severity = "blocker";
      } else if (ordinary.has(rule) && !informational) {
        severity = "green";
      }
      findings.push({ rule, severity, path, line });
    };
    const magic = bytes.subarray(0, 8).toString("hex");
    if (nativeMagic.test(magic) || /\.(?:node|dylib|so(?:\.\d+)*|dll|exe|a|o|class)$/i.test(path)) record("native");
    if (magic.startsWith("0061736d") || /\.wasm$/i.test(path)) record("wasm");
    if (archiveMagic.test(magic) || /\.(zip|tar|tgz|7z|jar|rar|gz)$/i.test(path)) record("opaque-archive");
    if (/(^|\/)package\.json$/i.test(path)) {
      const pkg = json(bytes, path);
      for (const name of ["preinstall", "install", "postinstall", "prepare"]) {
        if (Object.hasOwn(pkg.scripts ?? {}, name)) record(name);
      }
    }
    if (!isUtf8(bytes) || bytes.includes(0)) {
      if (!seen.size && !/^(?:89504e470d0a1a0a|ffd8ff|47494638|52494646|00000100|69636e73)/.test(magic)) record("blob");
      continue;
    }
    const docs = /\.(md|mdx|rst|lock|txt|svg)$/i.test(path) || /(^|\/)(package-lock\.json|pnpm-lock\.yaml)$/.test(path);
    const lines = bytes.toString().split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.length > 1500) record("long-line", i + 1);
      for (const [rule, pattern] of rules) {
        if (!seen.has(rule) && pattern.test(line)) record(rule, i + 1, docs);
      }
    }
  }
  return findings.sort((a, b) => ["blocker", "warning", "green"].indexOf(a.severity) -
    ["blocker", "warning", "green"].indexOf(b.severity));
}

export function diffTrees(before, after, oldFindings, findings) {
  const added = [], removed = [], modified = [];
  for (const [path, bytes] of after.files) {
    if (!before.files.has(path)) added.push(path);
    else if (!before.files.get(path).equals(bytes) || before.modes.get(path) !== after.modes.get(path)) modified.push(path);
  }
  for (const path of before.files.keys()) if (!after.files.has(path)) removed.push(path);
  const prior = new Set(oldFindings.map(f => f.rule + "\0" + f.path));
  const introduced = findings.filter(f => !prior.has(f.rule + "\0" + f.path));
  return { added, removed, modified, introduced };
}

if (import.meta.main) {
  const [, , remote, commit, ...permissions] = process.argv;
  const findings = scan(fetchTree(remote, commit).files, permissions);
  console.log(JSON.stringify(findings, null, 2));
  if (findings.some(f => f.severity === "blocker")) process.exitCode = 1;
}
