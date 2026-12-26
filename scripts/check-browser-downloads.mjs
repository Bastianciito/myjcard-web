const HOSTS = [
  "PLAYWRIGHT_DOWNLOAD_HOST",
  "PLAYWRIGHT_CHROMIUM_DOWNLOAD_HOST",
  "PLAYWRIGHT_FIREFOX_DOWNLOAD_HOST",
  "PLAYWRIGHT_WEBKIT_DOWNLOAD_HOST",
];

const problems = HOSTS.flatMap((name) => [
  name,
  `npm_config_${name.toLowerCase()}`,
  `npm_package_config_${name.toLowerCase()}`,
])
  .filter((name) => process.env[name])
  .map((name) => `${name} is set: browsers are not checked by hash, unset it`);

if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
  problems.push(
    "NODE_TLS_REJECT_UNAUTHORIZED is 0: browsers need TLS checks, unset it",
  );
}

for (const problem of problems) {
  process.stderr.write(`${problem}\n`);
}
process.exitCode = problems.length === 0 ? 0 : 1;
