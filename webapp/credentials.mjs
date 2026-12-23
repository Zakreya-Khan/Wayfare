// Issue a dedicated local identity. The root signing key exists only in this process.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { homedir } from "node:os";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  unlinkSync,
} from "node:fs";
import { X509Certificate, randomBytes } from "node:crypto";
import QRCode from "qrcode";
process.umask(0o077);
const root =
  process.argv[2] ||
  join(homedir(), "Library/Application Support/Wayfare Mobile");
mkdirSync(root, { recursive: true, mode: 0o700 });
const file = (k) => join(root, k);
const host =
  execFileSync("/usr/sbin/scutil", ["--get", "LocalHostName"], {
    encoding: "utf8",
  })
    .trim()
    .toLowerCase() + ".local";
if (!/^[a-z0-9-]+\.local$/.test(host))
  throw Error("Check the local Bonjour name.");
const run = (args, input) =>
  execFileSync("/opt/homebrew/opt/openssl@3/bin/openssl", args, {
    cwd: root,
    input,
    stdio: ["pipe", "pipe", "pipe"],
  });
const port = Number(process.argv[3] || 4487);
const url = "https://" + host + ":" + port + "/";
if (!existsSync(file("server.pem"))) {
  if (existsSync(file("server.key")) || existsSync(file("Wayfare Home.cer")))
    throw Error("Incomplete identity. Review the existing files first.");
  const ca = run([
    "genpkey",
    "-algorithm",
    "EC",
    "-pkeyopt",
    "ec_paramgen_curve:P-256",
  ]);
  try {
    run(
      [
        "req",
        "-new",
        "-x509",
        "-sha256",
        "-days",
        "820",
        "-key",
        "/dev/stdin",
        "-subj",
        "/CN=Wayfare Home " + randomBytes(3).toString("hex"),
        "-addext",
        "basicConstraints=critical,CA:TRUE,pathlen:0",
        "-addext",
        "keyUsage=critical,keyCertSign,cRLSign",
        "-addext",
        "nameConstraints=critical,permitted;DNS:" +
          host +
          ",excluded;IP:0.0.0.0/0.0.0.0,excluded;IP:0:0:0:0:0:0:0:0/0:0:0:0:0:0:0:0",
        "-out",
        "issuer.pem",
      ],
      ca,
    );
    run([
      "req",
      "-new",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:P-256",
      "-nodes",
      "-keyout",
      "server.key",
      "-subj",
      "/CN=" + host,
      "-out",
      "service.csr",
    ]);
    writeFileSync(
      file("server.ext"),
      [
        "basicConstraints=critical,CA:FALSE",
        "keyUsage=critical,digitalSignature",
        "extendedKeyUsage=serverAuth",
        "subjectAltName=DNS:" + host,
        "subjectKeyIdentifier=hash",
        "authorityKeyIdentifier=keyid,issuer",
      ].join("\n"),
    );
    run(
      [
        "x509",
        "-req",
        "-in",
        "service.csr",
        "-CA",
        "issuer.pem",
        "-CAkey",
        "/dev/stdin",
        "-set_serial",
        "0x" + randomBytes(16).toString("hex"),
        "-days",
        "790",
        "-sha256",
        "-extfile",
        "server.ext",
        "-out",
        "server.pem",
      ],
      ca,
    );
    run([
      "x509",
      "-in",
      "issuer.pem",
      "-outform",
      "DER",
      "-out",
      "Wayfare Home.cer",
    ]);
    for (let f of ["service.csr", "server.ext"]) unlinkSync(file(f));
  } finally {
    ca.fill(0);
  }
}
run([
  "verify",
  "-CAfile",
  "issuer.pem",
  "-verify_hostname",
  host,
  "-purpose",
  "sslserver",
  "server.pem",
]);
const issuer = new X509Certificate(readFileSync(file("Wayfare Home.cer")));
const config = {
  url,
  host,
  port,
  issuer: issuer.subject.slice(3),
  fingerprint: issuer.fingerprint256,
  expires: new X509Certificate(readFileSync(file("server.pem"))).validTo,
  qr: await QRCode.toDataURL(url, {
    margin: 3,
    width: 360,
    errorCorrectionLevel: "M",
  }),
};
writeFileSync(file("settings.json"), JSON.stringify(config));
console.log(
  "Verified private HTTPS certificate",
  url,
  "through",
  config.expires,
);
