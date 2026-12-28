import { EventEmitter, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { vscode } from "../utilities/vscode";
import { LibrariesService, JSON_Libraries } from './libraries.service';
import { TagsService } from './tags.service';
import { environment } from './../../environments/environment';
import { OptionsService } from './options.service';
import { Tag } from './tags.service';
import { LogsService } from './logs.service';
import { MediainfoService } from './mediainfo.service';
import { NGXLogger } from "ngx-logger";
import { debug } from '../debug';
import { AuthService } from './auth.service';
import { REGISTRY, SOLVER, SOLVER_MINIMAL } from '../solver';

@Injectable({
  providedIn: 'root'
})

export class AccessorsService {
  private _src = environment.src;
  private _dataUrl: string | null = null;
  public not_supported = false;
  public filename = "";
  public isEmpty = false;
  private _solver = SOLVER;
  private _is_vscode = environment.vscode;
  public showModalNeedPreserve = false;
  public showModalNeedLogin = false;
  public showModalAdd = false;
  public showModalUpdating = false;
  public updatingProgress = 0;
  public showModalUpdateAvailable = false;
  public newAccessorAdded = new EventEmitter<string>();
  public releaseList = new EventEmitter<string[]>();
  public repoExist = false;
  public templateExist = false;
  public forkExist = false;
  private _infoReady: Subscription | null = null;

  source_option: 'test_sequence' | 'url' | 'local' = 'test_sequence';

  constructor(
    private http: HttpClient,
    private _libs: LibrariesService,
    private _tags: TagsService,
    private _options: OptionsService,
    private _logs: LogsService,
    private _mediainfo: MediainfoService,
    private _auth: AuthService
    //private logger: NGXLogger
  ) {
    //this.logger.error("Your log message goes here");

    // Handle messages from the extension
    window.addEventListener('message', async e => {
      const { type, body, requestId } = e.data;
      switch (type) {
        case 'init':
          {
            if (body.untitled) {
              console.log("todo : init untitled");
              //editor.initUntitled();
              this.isEmpty = true;
            } else {
              //await editor.setData(body.uri.path, body.value, body.scripts, body.scriptsDirectory);
              this._src = body.uri.path;

              if (this._dataUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(this._dataUrl);
              }
              this._dataUrl = null;
              this.options.vsCodeScriptDirectory = body.scriptsDirectory;
              // The pipeline hands the source to GPAC, which opens it itself
              // and only knows http(s): a blob: built from the bytes is refused
              // as "not valid or cannot be found". The extension therefore
              // serves the document as a webview resource; the bytes are only
              // the fallback for an extension that does not send it.
              if (body.fileUrl) {
                this._dataUrl = body.fileUrl;
              } else {
                const blob = new Blob([body.value]);
                this._dataUrl = URL.createObjectURL(blob);
              }
            }
            if (this._dataUrl) {
              this.initFilterAndInfo(this._dataUrl, body.filter_list);
            } else {
              this.initFilterAndInfo(this._src, body.filter_list);
            }

            return;
          }
        case 'getFileData':
          {
            console.log("getFileData()");
            return;
          }
        case 'wasmReady':
          {
            this.libs.isReady = true;
            this.libs.readyEvent.emit();
            return;
          }
        case 'updateProfile':
          {
            this._auth.account = body.account;
            this._auth.githubUser = body.github;
            this._auth.hasGit = body.hasGit;
            return;
          }
        case 'newAccessor':
        case 'refreshList':
          {
            this.not_supported = false;
            // Same fallback as 'init': a document opened as untitled has no
            // data URL, and a refreshed list must still reach it.
            if (body.filter_list) {
              this.initFilterAndInfo(this._dataUrl || this._src, body.filter_list);
            }
            this.newAccessorAdded.emit(body.status);
            return;
          }
        case 'UpdateAvailable':
          {
            this.showModalUpdateAvailable = true;
            return;
          }
        case 'releaseList':
          {
            this.releaseList.emit(body.releases);
            return;
          }
        case 'updatingList':
          {
            if (body.end == true) {
              this.showModalUpdating = false;
            } else {
              this.showModalUpdating = true;
              this.updatingProgress = Math.round(100 * body.counter / body.total);
            }
            return;
          }
        case 'repoExist':
          {
            if (body.isTemplate) {
              this.templateExist = body.repoExist;
            } else {
              this.repoExist = body.repoExist;
            }
            return;
          }
        case 'forkExist':
          {
            this.forkExist = body.forkExist;
            return;
          }
      }
    });

    if (this.is_vscode) {
      vscode.postMessage({ type: 'ready' });
    } else {
      this.http.get<JSON_Libraries>("assets/filter_list.json")
        .subscribe(libs => {
          this.initFilterAndInfo(this._src, libs);
        });
    }
  }

  get isReady() {
    return this.libs.isReady;
  }

  get libs() {
    return this._libs;
  }

  get tags() {
    return this._tags;
  }

  set tag(tag: Tag) {
    this._tags.tag = tag;
  }

  get tag() {
    return this._tags.tag;
  }

  get integration() {
    return this._tags.integration;
  }

  get options() {
    return this._options;
  }

  get logs() {
    return this._logs;
  }

  get is_vscode() {
    return this._is_vscode;
  }

  get scriptDirectoryUrl() {
    return this._options.scriptDirectoryUrl;
  }
  set scriptDirectoryUrl(value: string) {
    this._options.scriptDirectoryUrl = value;
  }

  includeTags(tag: Tag) {
    return this._tags.includeTags(tag);
  }

  toogleTags(tag: Tag) {
    return this._tags.toogleTags(tag);
  }

  setRecommended() {
    // Accessors declare their extensions in lower case (as GPAC compares
    // them), so MARBLES.TIF has to be looked up as "tif".
    const parts = (this.source_option == 'local' ? this.filename : this._src).toLowerCase().split('.');
    // scan.nii.gz is known as "nii.gz", not as "gz".
    const double = parts.slice(-2).join('.');
    const ext = parts.length > 2 && this.tags.knows(double) ? double : parts.pop();
    this.libs.setRecommended(this._mediainfo.info, ext);
    this.tags.setRecommended(this._mediainfo.info, ext);

    if (this.libs._slctLibs.length == 0) {
      this.not_supported = true;
    }
  }

  public initFilterAndInfo(src: string, libs: any) {
    this.libs._allLibs = [];
    for (const filename in libs) {
      const lib = libs[filename];
      lib.url = (environment.unpublished.includes(filename) ? environment.unpublished_url : environment.server_url) + "/" + filename;
      lib.id = filename.replace('.wasm', '');
      this.libs._allLibs.push(lib);
    }

    this.libs.updateRecommended(libs);
    this.tags.updateRecommended(libs);
    this.libs.listChanged.emit();

    // One subscription at a time: each call used to add another, so a refresh
    // ran setRecommended once per earlier call on every MediaInfo result.
    this._infoReady?.unsubscribe();
    this._infoReady = this._mediainfo.readyEvent.subscribe(() => {
      //Default libs
      this.setRecommended();

      if (this.is_vscode && !this.onDemand) {
        // Ask the extension for the wasm of the recommended accessors. It
        // answers with wasmReady, and that is what emits readyEvent on this
        // path - without the request, nothing ever tells the preview to
        // insert the tag.
        this.libs.updateService();
      } else {
        this.libs.isReady = true;
        this.libs.readyEvent.emit();
      }
    });
    this._mediainfo.initInfo(src);
  }

  public updateView(){
    this.libs.readyEvent.emit();
  }

  get src() {
    return this._src;
  }

  set src(value: string) {
    this._src = value;

    if (this.libs.isReady){
      this._mediainfo.initInfo(value);
    }
  }

  public get html_preview() {
    switch (this.tags.integration) {
      case 'ArtPlayer':
        return this.artplayer_template;
      case 'Script':
        return this.script_template;
      case 'Universal tags':
        return this.universal_template;
    }
    return "";
  }


  private get with_template() {
    return this.libs._slctLibs.map(x => x.id).join(";");
  }

  private get artplayer_template() {
    return `var art = new Artplayer({
      container: '.artplayer-app',
      url: '${this._src}',
      plugins: [
        ${this.tag == 'canvas' ? 'UniversalCanvas' : 'UniversalVideo'}({
          using: "${this._solver}",
          with: "${this.with_template}",
          scriptDirectory: "${this.options.scriptDirectoryUrl}",
        }),
        ],
      });
    `;
  }

  private get universal_template() {
    return `<${this.tag} is="${this.tags.is}" ${this.tag == 'canvas' ? 'data-url' : 'src'}="${this._src}" using="${this._solver}" with="${this.with_template}" ${this.options.optionsStr} ${this.logs.logsStr}>`;
  }

  private get script_template() {
    let template = `new MutationObserver(mutations => mutations.forEach(mutation => mutation.addedNodes.forEach(el => {`;

    if (this.tags.includeTags('img')) {
      template += `
      if (el instanceof HTMLImageElement)
        el.onerror = () => decode(el, false, false);`;
    }

    if (this.tags.includeTags('audio')) {
      template += `
      if (el instanceof HTMLAudioElement)
        el.onerror = () => decode(el, false, false);`;
    }

    if (this.tags.includeTags('video')) {
      template += `
      if (el instanceof HTMLVideoElement)
        el.onerror = () => decode(el, false, false);`;
    }

    template += `
  }))).observe(document.documentElement, {subtree: true, childList: true});`;

    return template;
  }

  public get isScript() {
    return this.tags.integration == 'Script' || this.tags.integration == 'ArtPlayer';
  }

  public get isTag() {
    return this.tags.integration == 'Universal tags';
  }


  // The list the user has not touched is only a starting point (see
  // LibrariesService.edited): the solver completes it from the registry.
  private get onDemand() {
    return this.is_vscode && !this.libs.edited && !this.options.script_directory;
  }

  // The accessor to name all the same: nothing in a scene asks for the one that
  // plays it, another accessor also claims .vc2, and an animated MNG is only
  // drawn when its own is there from the start.
  private get named() {
    return this.libs._slctLibs.find(x => ["btplay_1", "ffmpeg-vc2_1", "libmng_1"].includes(x.id));
  }

  private get accessors_attributes() {
    if (!this.onDemand) {
      return `using="${this._solver}" with="${this.with_template}"`;
    }
    // The minimal solver is enough for a picture or a sound, unless an
    // accessor does not work with it.
    const minimal = (this.tag == 'img' || this.tag == 'audio')
      && this.libs._slctLibs.every((x: any) => !x.using || x.using.includes(SOLVER_MINIMAL));
    const named = this.named;
    return `using="${minimal ? SOLVER_MINIMAL : SOLVER}" registry="${REGISTRY}" patents="any"`
      + (named ? ` with="${named.id}"` : '')
      + (named?.id == 'btplay_1' ? ' interactive width="640" height="480"' : '');
  }

  public get html_code() {
    return `<${this.tag} is="${this.tags.is}" ${this.tag != 'canvas' ? "id=preview_tag" : ""} ${this.tag == 'canvas' ? 'data-url' : 'src'}="${this.is_vscode ? this._dataUrl : this._src}" ${this.accessors_attributes} ${this.options.optionsStr} ${this.is_vscode && !this.onDemand && !this.options.script_directory ? 'script-directory="' + this.options.vsCodeScriptDirectory + '"' : ''} ${this.logs.logsStr} print="console" printErr="console" noCleanupOnExit=true >`;
  }

  public get id() {
    return this.tag == 'canvas' ? "canvas" : "preview_tag";
  }

  public get info() {
    return this._mediainfo.info;
  }

  updateLibraries() {
    vscode.postMessage({ type: 'updateList' });
  }
}
