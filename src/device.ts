import { isPhone } from "./local";
import { Capacitor } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
export const native = isPhone || Capacitor.isNativePlatform();
export async function sendFile(blob: Blob, name: string) {
  const clean = name.replace(/[^a-z0-9._ -]/gi, "_");
  const data = await new Promise<string>((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  let path = "wayfare/" + crypto.randomUUID() + "/" + clean;
  const { uri } = await Filesystem.writeFile({
    path,
    directory: Directory.Cache,
    data,
    recursive: true,
  });
  try {
    await Share.share({ files: [uri], title: clean });
  } finally {
    setTimeout(
      () =>
        Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(
          () => {},
        ),
      900000,
    );
  }
}
if (native && !isPhone)
  document.addEventListener("click", (e) => {
    let a = (e.target as Element)?.closest("a");
    if (!a || !a.href.startsWith("https://")) return;
    e.preventDefault();
    Browser.open({ url: a.href }).catch(() =>
      alert("Unable to open the link."),
    );
  });
