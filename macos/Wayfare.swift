import Cocoa
import WebKit
import PDFKit
import Vision
import CryptoKit

func recognize(_ image:CGImage) throws ->String {
    let request=VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection=true
    request.recognitionLanguages=["en-US","es-ES"]
    try VNImageRequestHandler(cgImage:image,options:[:]).perform([request])
    return (request.results ?? []).compactMap{$0.topCandidates(1).first?.string}.joined(separator:"\n")
}
func scan(_ bytes:Data) throws ->String {
    var text=""
    if bytes.starts(with:Data("%PDF".utf8)),let pdf=PDFDocument(data:bytes),!pdf.isLocked {
        for i in 0..<min(pdf.pageCount,20){
            guard let page=pdf.page(at:i) else {continue}
            if let s=page.string, s.count>12 {text+=s+"\n"}
            else if let img=page.thumbnail(of:NSSize(width:1800,height:2400),for:.mediaBox).cgImage(forProposedRect:nil,context:nil,hints:nil){text+=try recognize(img)+"\n"}
        }
    } else if let img=NSImage(data:bytes)?.cgImage(forProposedRect:nil,context:nil,hints:nil) {text=try recognize(img)}
    return String(text.prefix(170000))
}

@MainActor final class Desktop:NSObject,NSApplicationDelegate,WKUIDelegate,WKNavigationDelegate,WKScriptMessageHandlerWithReply {
    let fm=FileManager.default
    lazy var dataDir=fm.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("Wayfare Personal",isDirectory:true)
    lazy var library=TravelLibrary(dir:dataDir)
    lazy var nearby=Nearby(library)
    var shareService:NSSharingService?
    var editing=true
    let index=Bundle.main.url(forResource:"index",withExtension:"html")!
    var window:NSWindow!
    var page:WKWebView!
    var printable:WKWebView?
    var previews=[NSWindow]()
    var loaded=false
    var pendingClip:[String:String]?
    func application(_ app:NSApplication, open urls:[URL]){
        guard let url=urls.first,url.scheme=="wayfare-personal",url.host=="clip",
              url.absoluteString.utf8.count<20000,let parts=URLComponents(url:url,resolvingAgainstBaseURL:false) else{return}
        func read(_ key:String,_ limit:Int)->String {String((parts.queryItems?.first(where:{$0.name==key})?.value ?? "").prefix(limit))}
        let source=read("url",1200)
        guard source.isEmpty || URL(string:source)?.scheme=="https" else{return}
        pendingClip=["title":read("title",200),"url":source,"memo":read("memo",1800)]
        sendClip()
    }
    func sendClip(){
        guard loaded,let item=pendingClip else{return}
        pendingClip=nil
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        page.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('wayfare-clip',{detail:clip}))",arguments:["clip":item],in:nil,in:.page,completionHandler:nil)
    }
    func applicationDidFinishLaunching(_ note:Notification) {
        do{try fm.createDirectory(at:dataDir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])}catch{NSApp.presentError(error);NSApp.terminate(nil);return}
        let config=WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"wayfare")
        page=WKWebView(frame:.zero,configuration:config)
        page.uiDelegate=self
        page.navigationDelegate=self
        window=NSWindow(contentRect:NSMakeRect(0,0,1280,820),styleMask:[.titled,.resizable,.closable,.miniaturizable],backing:.buffered,defer:false)
        window.title="Wayfare"
        window.minSize=NSMakeSize(390,580)
        window.isReleasedWhenClosed=false
        window.contentView=page
        window.center()
        window.setFrameAutosaveName("WayfareWindow")
        nearby.allowSync={ [weak self] in self?.editing==false }
        nearby.statusChanged={ [weak self] changed,_ in
            self?.page.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('wayfare-sync',{detail:changed}))",arguments:["changed":changed],in:nil,in:.page,completionHandler:nil)
        }
        menu()
        page.loadFileURL(index,allowingReadAccessTo:index)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows:Bool)->Bool {
        window.makeKeyAndOrderFront(nil);return true
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func menu(){
        let main=NSMenu()
        func make(_ title:String)->NSMenu {
            let item=NSMenuItem()
            main.addItem(item)
            let m=NSMenu(title:title);item.submenu=m;return m
        }
        let app=make("Wayfare")
        app.addItem(withTitle:"About Wayfare",action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        app.addItem(withTitle:"Hide Wayfare",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"Quit Wayfare",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let file=make("File")
        func item(_ m:NSMenu,_ title:String,_ key:String,_ command:String){
            let row=m.addItem(withTitle:title,action:#selector(run(_:)),keyEquivalent:key)
            row.target=self;row.representedObject=command
        }
        item(file,"My Trips","o","trips")
        item(file,"Import Receipt…","i","inbox")
        item(file,"AirDrop & Offline Access…","s","offline")
        item(file,"Share & Export…","p","share")
        file.addItem(.separator())
        file.addItem(withTitle:"Close",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        let edit=make("Edit")
        for (label,cmd,key) in [("Undo","undo:","z"),("Redo","redo:","Z"),("Cut","cut:","x"),("Copy","copy:","c"),("Paste","paste:","v"),("Select All","selectAll:","a")]{
            edit.addItem(withTitle:label,action:Selector(cmd),keyEquivalent:key)
        }
        let trip=make("Trip")
        item(trip,"Travel Wallet","1","wallet")
        item(trip,"Today","2","today")
        item(trip,"Travel Tools","3","tools")
        item(trip,"Search Trip","f","search")
        trip.addItem(.separator())
        item(trip,"New Stop","n","add")
        item(trip,"New Booking","b","booking")
        item(trip,"New Expense","e","expense")
        item(trip,"Packing List","","pack")
        item(trip,"Save Web Link","","clip")
        item(trip,"Settings…",",","settings")
        let win=make("Window")
        win.addItem(withTitle:"Minimize",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        win.addItem(withTitle:"Zoom",action:#selector(NSWindow.performZoom(_:)),keyEquivalent:"")
        NSApp.windowsMenu=win
        NSApp.mainMenu=main
    }
    @objc func run(_ item:NSMenuItem){
        guard let name=item.representedObject as? String else{return}
        window.makeKeyAndOrderFront(nil)
        page.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('wayfare-menu',{detail:key}));",arguments:["key":name],in:nil,in:.page,completionHandler:nil)
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        guard let url=action.request.url else{decisionHandler(.cancel);return}
        if url.scheme=="https" && action.navigationType == .linkActivated {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel);return
        }
        let internalPage=url.isFileURL && url.standardizedFileURL.path==index.standardizedFileURL.path
        let blank=url.scheme=="about" && (webView === printable || action.targetFrame?.isMainFrame==false)
        decisionHandler(internalPage || blank ? .allow:.cancel)
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        if webView === printable {
            let operation=webView.printOperation(with:NSPrintInfo.shared)
            operation.runModal(for:window,delegate:nil,didRun:nil,contextInfo:nil)
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){if webView === page {loaded=false;page.reload()}}
    func webView(_ webView:WKWebView,runOpenPanelWith params:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        let pick=NSOpenPanel()
        pick.canChooseDirectories=false
        pick.allowsMultipleSelection=params.allowsMultipleSelection
        pick.beginSheetModal(for:window){ r in completionHandler(r == .OK ? pick.urls:nil) }
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ()->Void){
        let a=NSAlert();a.messageText=message;a.addButton(withTitle:"OK");a.beginSheetModal(for:window){ _ in completionHandler() }
    }
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (Bool)->Void){
        let a=NSAlert();a.messageText=message;a.addButton(withTitle:"Continue");a.addButton(withTitle:"Cancel");a.beginSheetModal(for:window){ result in completionHandler(result == .alertFirstButtonReturn) }
    }
    func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (String?)->Void){
        let a=NSAlert();a.messageText=prompt;a.addButton(withTitle:"OK");a.addButton(withTitle:"Cancel")
        let field=NSTextField(frame:NSMakeRect(0,0,300,26));field.stringValue=defaultText ?? "";a.accessoryView=field
        a.beginSheetModal(for:window){ result in completionHandler(result == .alertFirstButtonReturn ? field.stringValue:nil) }
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage,replyHandler reply:@escaping (Any?,String?)->Void){
        guard message.frameInfo.isMainFrame, message.webView === page,page.url?.standardizedFileURL.path==index.standardizedFileURL.path,
            let body=message.body as? [String:String],let action=body["action"] else {reply(nil,"Unavailable");return}
        let value=body["value"] ?? ""
        do {
            if action=="ready" {loaded=true;editing=false;try? nearby.listen();reply(true,nil);sendClip();return}
            if action=="editing" {editing=value=="1";reply(true,nil);return}
            if action=="mobile" {
                let dir=dataDir.deletingLastPathComponent().appendingPathComponent("Wayfare Mobile")
                let settings=dir.appendingPathComponent("settings.json")
                guard fm.fileExists(atPath:settings.path) else {reply(NSNull(),nil);return}
                var state=try object(Data(contentsOf:settings))
                let auth=dir.appendingPathComponent("access.hash")
                let request=dir.appendingPathComponent("enroll.json")
                let stamp=dir.appendingPathComponent("activity.json")
                if value=="pair" {
                    var bytes=Data(count:8)
                    guard bytes.withUnsafeMutableBytes({SecRandomCopyBytes(kSecRandomDefault,8,$0.baseAddress!)})==errSecSuccess else {throw SyncError.damaged}
                    let code=bytes.map{String(format:"%02X",$0)}.joined()
                    try protectedWrite(json(["hash":digest(Data(code.utf8)),"until":Date().timeIntervalSince1970+900]),request)
                    state["code"]=code
                }
                if value=="revoke" {
                    for f in [request,auth,stamp] where fm.fileExists(atPath:f.path) {try fm.removeItem(at:f)}
                }
                if value=="cert" {NSWorkspace.shared.activateFileViewerSelecting([dir.appendingPathComponent("Wayfare Home.cer")])}
                if let data=try? Data(contentsOf:stamp){state["activity"]=try? object(data)}
                state["paired"]=fm.fileExists(atPath:auth.path)
                if let contents=try? Data(contentsOf:request),let request=try? object(contents),let until=request["until"] as? Double {
                    state["pending"]=until>Date().timeIntervalSince1970
                }
                reply(state,nil);return
            }
            if action=="dropInfo" {
                guard let url=Bundle.main.url(forResource:"AirDrop-install",withExtension:"json") else {reply(NSNull(),nil);return}
                reply(try object(Data(contentsOf:url)),nil);return
            }
            if action=="revision" {reply(try library.stamp(),nil);return}
            if action=="nearby" {
                switch value {
                case "enable":
                    if nearby.secret==nil {try nearby.pair()}
                    try nearby.listen()
                    reply(nearby.secret?.base64EncodedString(),nil);return
                case "forget":try nearby.forget()
                case "retry":try nearby.listen()
                default:break
                }
                reply(nearby.status(),nil);return
            }
            if action=="print",let html=body["html"] {
                let cfg=WKWebViewConfiguration()
                cfg.defaultWebpagePreferences.allowsContentJavaScript=false
                let p=WKWebView(frame:NSMakeRect(0,0,760,1000),configuration:cfg)
                printable=p;p.navigationDelegate=self
                p.loadHTMLString(html,baseURL:nil);reply(true,nil);return
            }
            if let key=body["key"] {
                let id=SHA256.hash(data:Data(key.utf8)).map{String(format:"%02x",$0)}.joined()
                let primary=key=="wayfare.workspaces.v1"
                let file=dataDir.appendingPathComponent(primary ? "Library.json":id+".data")
                switch action {
                case "read":
                    if fm.fileExists(atPath:file.path){reply(try String(contentsOf:file,encoding:.utf8),nil)}
                    else{reply(NSNull(),nil)}
                case "write":
                    if primary {try library.localWrite(Data(value.utf8),expected:body["expected"])}
                    else {try protectedWrite(Data(value.utf8),file)}
                    try fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:file.path)
                    reply(true,nil)
                case "remove" where !primary:
                    if fm.fileExists(atPath:file.path){try fm.removeItem(at:file)}
                    reply(true,nil)
                default:reply(nil,"Unknown operation")
                }
                return
            }
            guard let data=Data(base64Encoded:value) else {reply(nil,"Invalid data");return}
            if action=="airdrop" {
                guard let service=NSSharingService(named:.sendViaAirDrop) else {reply(nil,"AirDrop is unavailable. Save ZIP and share from Finder.");return}
                let dir=fm.temporaryDirectory.appendingPathComponent("Wayfare-Transfers",isDirectory:true)
                try fm.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
                for old in (try? fm.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.creationDateKey])) ?? [] {
                    if let date=try? old.resourceValues(forKeys:[.creationDateKey]).creationDate,date.timeIntervalSinceNow < -3600 {try? fm.removeItem(at:old)}
                }
                let file=dir.appendingPathComponent("Wayfare-"+String(UUID().uuidString.prefix(8))+".zip")
                try protectedWrite(data,file)
                guard service.canPerform(withItems:[file]) else {try? fm.removeItem(at:file);reply(nil,"Use Save ZIP and share from Finder.");return}
                shareService=service
                service.perform(withItems:[file])
                DispatchQueue.main.asyncAfter(deadline:.now()+3600){try? FileManager.default.removeItem(at:file)}
                reply(true,nil);return
            }
            if action=="scan" {
                DispatchQueue.global(qos:.userInitiated).async {
                    let result=try? scan(data)
                    DispatchQueue.main.async{if let text=result,!text.isEmpty{reply(text,nil)}else{reply(nil,"Could not read the document.")}}
                }
                return
            }
            if action=="preview" {
                let view:NSView
                if let pdf=PDFDocument(data:data) {
                    let v=PDFView();v.autoScales=true;v.document=pdf;view=v
                }else if let image=NSImage(data:data) {
                    let v=NSImageView();v.image=image;v.imageScaling = .scaleProportionallyUpOrDown;view=v
                }else {reply(nil,"Preview unavailable.");return}
                let w=NSWindow(contentRect:NSMakeRect(0,0,800,680),styleMask:[.closable,.resizable,.titled],backing:.buffered,defer:false)
                w.title="Travel document";w.isReleasedWhenClosed=false;w.contentView=view;w.center();w.makeKeyAndOrderFront(nil)
                previews=previews.filter{$0.isVisible}+[w];reply(true,nil);return
            }
            guard action=="export",let name=body["name"] else {reply(nil,"Unknown request");return}
            let panel=NSSavePanel()
            panel.nameFieldStringValue=(name as NSString).lastPathComponent
            panel.beginSheetModal(for:window){ result in
                guard result == .OK,let url=panel.url else {reply(false,nil);return}
                do {try data.write(to:url,options:.atomic);try self.fm.setAttributes([.posixPermissions:0o600],ofItemAtPath:url.path);reply(true,nil)}
                catch{reply(nil,"Could not save the file.")}
            }
        }catch {reply(nil,"Unable to access local data. Check available disk space.")}
    }
}
@main struct MacMain { @MainActor static func main() {
let app=NSApplication.shared
let desktop=Desktop()
app.setActivationPolicy(.regular)
app.delegate=desktop
withExtendedLifetime(desktop){app.run()}
}
}
