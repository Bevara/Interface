const version = require("../../player/version.js").version;
const build = require("../../player/version.js").build;

export const environment = {
  production: true,
  vscode:false,
  // The solver, the tag scripts and the published accessors: the Showcase no
  // longer hosts them, so ../accessors/ answers 404 for all of these.
  server_url : "https://registry.bevara.ddns.net/accessors",
  // The accessors the registry does not publish, which the Showcase keeps.
  unpublished_url : "https://bevara.github.io/Showcase/accessors",
  unpublished : ["ffmpeg-hevc_1.wasm", "ffmpeg-x264_1.wasm", "libape_1.wasm", "libisac_1.wasm", "libjbig2_1.wasm", "libpoppler_1.wasm", "libqoi_1.wasm", "libsilk_1.wasm", "libx265_1.wasm"],
  cas_url : "http://192.168.1.120:8000",
  auth_url : "http://192.168.1.120:5000",
  accessor_version : build,
  src:'https://bevara.ddns.net/test-signals/JXL/red-room.jxl',
  tags_version : version
};
