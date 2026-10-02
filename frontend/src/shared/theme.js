function syncDocumentTheme() {
  const styles = getComputedStyle(document.documentElement);
  const token = (name) => styles.getPropertyValue(name).trim();
  const navy = token("--color-navy-950");
  const gold = token("--color-gold-500");
  const light = token("--color-text-on-dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", navy);
  const favicon = document.querySelector("#app-icon");
  if (favicon) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="44" fill="${navy}"/><g stroke="${light}" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="20" y1="95" x2="72" y2="95"/><polyline points="35,115 35,107 55,107"/><line x1="180" y1="95" x2="128" y2="95"/><polyline points="165,115 165,107 145,107"/></g><g stroke="${gold}" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"><polygon points="90,40 110,40 105,55 95,55"/><polygon points="95,62 105,62 116,120 100,140 84,120"/></g></svg>`;
    favicon.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
}

syncDocumentTheme();
