const version = require("../../player/version.js").version;
const build = require("../../player/version.js").build;

export const environment = {
  production: false,
  vscode:true,
  server_url : "https://bevara.ddns.net",
  unpublished_url : "",
  unpublished : [] as string[],
  cas_url : "http://192.168.1.120:8000",
  auth_url : "http://192.168.1.120:5000",
  accessor_version : build,
  src:'',
  tags_version : version
};
