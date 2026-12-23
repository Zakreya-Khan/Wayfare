import { cpSync } from "node:fs";
import { join } from "node:path";
const folder = "iphone/App";
for (const name of ["Sync.swift", "Transport.swift"])
  cpSync(join("apple", name), join(folder, name));
cpSync("dist", join(folder, "public"), { recursive: true });
cpSync("licenses", join(folder, "public", "licenses"), { recursive: true });
cpSync("CREDITS.md", join(folder, "public", "CREDITS.md"));
console.log("iPhone source project and shared native code prepared.");
