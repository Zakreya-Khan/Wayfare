const el = (k) => document.getElementById(k);
async function read() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("https://")) return;
  const u = new URL(tab.url);
  el("name").value = (tab.title || "").slice(0, 200);
  el("url").value = (u.origin + u.pathname).slice(0, 1200);
  const [v] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => String(window.getSelection()).slice(0, 1800),
  });
  el("memo").value = v.result || "";
}
read().catch(() => {});
function draft() {
  const u = el("url").value.trim();
  el("message").textContent = "";
  if (u) {
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password)
        throw Error();
    } catch {
      el("message").textContent =
        "Use an HTTPS link without credentials or leave the source blank.";
      return;
    }
  }
  return new URLSearchParams({
    title: el("name").value,
    url: u,
    memo: el("memo").value,
  });
}
el("send").onclick = async () => {
  const data = draft();
  if (!data) return;
  await chrome.tabs.create({
    url: "http://127.0.0.1:4387/#clip=" + data.toString(),
  });
  window.close();
};
el("mac").addEventListener("click", (event) => {
  const data = draft();
  if (!data) {
    event.preventDefault();
    return;
  }
  el("mac").href =
    "wayfare-personal://clip?" + data.toString().replaceAll("+", "%20");
});
