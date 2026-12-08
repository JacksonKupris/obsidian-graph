// release.js - what a published release of the plugin must hold and when one is newer than the one running. One copy: the
// plugin updates itself with it (plugin/85-update.js) and scripts/install_release.js installs with it, so the two can't
// disagree about a release. Pure: it reads nothing and writes nothing.
const VGRelease = (() => {
  // each plugin's releases: Vault Graph's are made here; Vault HQ's repository builds itself from this one (release-repos/)
  const GRAPH_REPO = "JacksonKupris/obsidian-graph", HQ_REPO = "JacksonKupris/obsidian-vault-hq";
  const REPO = typeof VG_PART !== "undefined" && VG_PART === "hq" ? HQ_REPO : GRAPH_REPO;
  const FILES = ["main.js", "manifest.json", "styles.css"];   // what Obsidian and BRAT install
  const SEMVER = /^\d+\.\d+\.\d+$/;
  // is version a newer than b? Only plain x.y.z counts, so a pre-release or a stray tag never replaces a release
  const newer = (a, b) => {
    if (!SEMVER.test(a) || !SEMVER.test(b)) return false;
    const x = a.split(".").map(Number), y = b.split(".").map(Number);
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  };
  const assetUrls = release => Object.fromEntries(((release && release.assets) || []).map(a => [a.name, a.browser_download_url]));
  const missing = release => FILES.filter(f => !assetUrls(release)[f]);
  // what is wrong with a release's downloaded files, or null when they are what the release says: all three present, the
  // manifest the tag's version and (when ownId is given) this plugin's, and a main.js that is code rather than an error page
  // appVersion (the Obsidian running, when known) is held to the release's minAppVersion, so no path installs a release the app can't load
  const problem = (release, files, ownId, appVersion) => {
    const gone = FILES.filter(f => typeof (files || {})[f] !== "string" || !files[f].trim());
    if (gone.length) return `release ${release.tag_name} has no ${gone.join(", ")}`;
    let man; try { man = JSON.parse(files["manifest.json"]); } catch (e) { return `release ${release.tag_name}'s manifest.json isn't JSON`; }
    if (man.version !== release.tag_name) return `release ${release.tag_name} carries manifest ${man.version}`;
    if (ownId && man.id !== ownId) return `release ${release.tag_name} is plugin "${man.id}", not "${ownId}"`;
    if (!/module\.exports/.test(files["main.js"])) return `release ${release.tag_name}'s main.js isn't a plugin`;
    if (appVersion && man.minAppVersion && newer(man.minAppVersion, appVersion)) return `release ${release.tag_name} needs Obsidian ${man.minAppVersion} (this is ${appVersion})`;
    return null;
  };
  // installing an older release while Update automatically is on: the plugin installs the latest again at its next check
  const rollbackNote = (installed, latest, autoUpdate) => latest && autoUpdate && newer(latest, installed)
    ? `${latest} is the latest release, and Update automatically will install it again: turn that off in Settings > Vault Graph to stay on ${installed}` : null;
  return { REPO, HQ_REPO, FILES, newer, assetUrls, missing, problem, rollbackNote };
})();
