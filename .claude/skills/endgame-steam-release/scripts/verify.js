// Run in a signed-in Steamworks tab (the Builds page) with the browser's JavaScript tool. Fill in the manifest id of each
// depot from the new build's row. Every `fingerprint` must equal the one in <ci>/fingerprints.json.
// Steam lists folders and links with an all-zero checksum, so those are left out on both sides.
const app = '5629950', manifests = { 5629951: 'ID', 5629952: 'ID', 5629953: 'ID', 5866470: 'ID' };
const report = {};
for (const [depot, id] of Object.entries(manifests)) {
  const html = await (await fetch(`/apps/depotmanifest/${app}/${depot}/${id}`, { credentials: 'include' })).text();
  const sums = [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('tr')]
    .flatMap(r => r.textContent.match(/\b[0-9a-f]{40}\b/gi) || []).map(s => s.toLowerCase()).filter(s => !/^0+$/.test(s));
  const unique = [...new Set(sums)].sort();
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(unique.join('\n')));
  report[depot] = { files: sums.length, unique: unique.length, fingerprint: [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 12) };
}
JSON.stringify(report);
