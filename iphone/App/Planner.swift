import UIKit
import WebKit
import PDFKit
import Vision
import PassKit
import LocalAuthentication
import UserNotifications
import UniformTypeIdentifiers

final class Planner:UIViewController,WKUIDelegate,WKNavigationDelegate,WKScriptMessageHandlerWithReply,PKAddPassesViewControllerDelegate {
    let fm=FileManager.default
    let prefs=UserDefaults.standard
    lazy var library=TravelLibrary(dir:fm.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0].appendingPathComponent("Wayfare Personal",isDirectory:true))
    lazy var nearby=Nearby(library)
    let alerts=TravelAlerts()
    var ready=false,visible=false,editing=true,openToday=false
    var page:WKWebView!
    let index=Bundle.main.url(forResource:"index",withExtension:"html",subdirectory:"public")!
    func addPassesViewControllerDidFinish(_ controller:PKAddPassesViewController){controller.dismiss(animated:true)}
    var timer:Timer?
    override func loadView(){
        let config=WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self,contentWorld:.page,name:"wayfarePhone")
        page=WKWebView(frame:.zero,configuration:config)
        page.scrollView.contentInsetAdjustmentBehavior = .never
        page.navigationDelegate=self;page.uiDelegate=self
        view=page
        nearby.allowSync={ [weak self] in
            guard let self=self else{return false}
            return self.ready && !self.editing && self.visible
        }
        nearby.statusChanged={ [weak self] changed,_ in
            self?.page.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('wayfare-sync',{detail:changed}))",arguments:["changed":changed],in:nil,in:.page,completionHandler:nil)
        }
        timer=Timer.scheduledTimer(withTimeInterval:45,repeats:true){ [weak self] _ in
            Task { @MainActor in self?.nearby.discover() }
        }
    }
    func open(){
        if page.url==nil {
            do{
                try fm.createDirectory(at:library.dir,withIntermediateDirectories:true,attributes:[.protectionKey:FileProtectionType.complete])
                // Personal export seeds a new install once. Updates never replace local edits.
                let source=index.deletingLastPathComponent().appendingPathComponent("Initial")
                let first=source.appendingPathComponent("Library.json")
                if !fm.fileExists(atPath:library.url.path),fm.fileExists(atPath:first.path) {
                    var db=try object(Data(contentsOf:first))
                    db["syncBase"]=try TravelLibrary.hashes(db)
                    for file in try fm.contentsOfDirectory(at:source,includingPropertiesForKeys:nil) where file.pathExtension=="data" {
                        try protectedWrite(Data(contentsOf:file),library.dir.appendingPathComponent(file.lastPathComponent))
                    }
                    try protectedWrite(json(db),library.url)
                }
                page.loadFileURL(index,allowingReadAccessTo:index)
            }catch{notice("Could not load your trip. Check free space and reopen the app.")}
        }else if ready {
            showToday();nearby.discover()
            page.evaluateJavaScript("window.dispatchEvent(new Event('wayfare-resume'))")
        }
    }
    func showToday(){
        if openToday && ready && visible && !editing {
            openToday=false
            page.evaluateJavaScript("window.dispatchEvent(new CustomEvent('wayfare-menu',{detail:'today'}))")
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){ready=false;webView.reload()}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void){
        guard let url=action.request.url else{decisionHandler(.cancel);return}
        if url.scheme=="https" && action.navigationType == .linkActivated {
            UIApplication.shared.open(url)
            decisionHandler(.cancel);return
        }
        decisionHandler(url.isFileURL && url.standardizedFileURL.path==index.standardizedFileURL.path ? .allow:.cancel)
    }
    func notice(_ message:String,done:@escaping ()->Void = {}){
        let panel=UIAlertController(title:"Wayfare",message:message,preferredStyle:.alert)
        panel.addAction(UIAlertAction(title:"OK",style:.default){_ in done()})
        present(panel,animated:true)
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ()->Void){notice(message,done:completionHandler)}
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (Bool)->Void){
        let panel=UIAlertController(title:"Wayfare",message:message,preferredStyle:.alert)
        panel.addAction(UIAlertAction(title:"Cancel",style:.cancel){_ in completionHandler(false)})
        panel.addAction(UIAlertAction(title:"Continue",style:.default){_ in completionHandler(true)})
        present(panel,animated:true)
    }
    func webView(_ webView:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (String?)->Void){
        let panel=UIAlertController(title:"Wayfare",message:prompt,preferredStyle:.alert)
        panel.addTextField{$0.text=defaultText}
        panel.addAction(UIAlertAction(title:"Cancel",style:.cancel){_ in completionHandler(nil)})
        panel.addAction(UIAlertAction(title:"OK",style:.default){_ in completionHandler(panel.textFields?.first?.text)})
        present(panel,animated:true)
    }
    func share(_ data:Data,_ name:String)throws {
        let dir=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at:dir,withIntermediateDirectories:true)
        let url=dir.appendingPathComponent((name as NSString).lastPathComponent)
        guard url.deletingLastPathComponent().standardizedFileURL.path==dir.standardizedFileURL.path else {throw SyncError.damaged}
        try protectedWrite(data,url)
        let panel=UIActivityViewController(activityItems:[url],applicationActivities:nil)
        panel.popoverPresentationController?.sourceView=view
        panel.popoverPresentationController?.sourceRect=CGRect(x:view.bounds.midX,y:view.bounds.midY,width:1,height:1)
        panel.completionWithItemsHandler={_,_,_,_ in try? FileManager.default.removeItem(at:dir)}
        present(panel,animated:true)
    }
    @objc func dismissPreview(){dismiss(animated:true)}
    func preview(_ bytes:Data)throws {
        let panel=UIViewController()
        if let pdf=PDFDocument(data:bytes) {
            let pdfView=PDFView();pdfView.document=pdf;pdfView.autoScales=true
            panel.view=pdfView
        }else if let image=UIImage(data:bytes){
            let v=UIImageView(image:image);v.contentMode = .scaleAspectFit;v.backgroundColor = .systemBackground
            panel.view=v
        }else {throw SyncError.damaged}
        panel.navigationItem.rightBarButtonItem=UIBarButtonItem(barButtonSystemItem:.done,target:self,action:#selector(dismissPreview))
        present(UINavigationController(rootViewController:panel),animated:true)
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage,replyHandler reply:@escaping (Any?,String?)->Void){
        guard message.frameInfo.isMainFrame,message.webView===page,page.url?.standardizedFileURL.path==index.standardizedFileURL.path,
              let args=message.body as? [String:String],let action=args["action"] else {reply(nil,"Unavailable");return}
        let value=args["value"] ?? ""
        do {
            switch action {
            case "ready":
                ready=true;editing=false;showToday();nearby.discover()
            case "editing":editing=value=="1"
            case "nearby":
                if value=="pair"{try nearby.pair(args["code"] ?? "");nearby.discover()}
                if value=="forget"{try nearby.forget()}
                if value=="retry"{nearby.discover()}
                var state=nearby.status()
                state["protect"]=prefs.bool(forKey:"protect")
                state["minutes"]=prefs.integer(forKey:"minutes")
                state["flight"]=FlightProvider.key != nil
                reply(state,nil);return
            case "protect":
                let context=LAContext()
                context.evaluatePolicy(.deviceOwnerAuthentication,localizedReason:"Change your Wayfare app lock"){ ok,_ in
                    DispatchQueue.main.async {
                        if ok {self.prefs.set(value=="1",forKey:"protect");reply(true,nil)}
                        else {reply(nil,"Set up a device passcode and authenticate to change the lock.")}
                    }
                }
                return
            case "authorize":
                Task { @MainActor in
                    let allowed=(try? await alerts.center.requestAuthorization(options:[.alert,.sound])) ?? false
                    if allowed {reply(true,nil)}else{reply(nil,"Allow notifications in iPhone Settings first.")}
                }
                return
            case "alerts":
                if let raw=args["minutes"],let mins=Int(raw),[0,30,60,90,120,180].contains(mins){prefs.set(mins,forKey:"minutes")}
                Task { @MainActor in
                    do {reply(try await alerts.schedule(value),nil)}catch{reply(nil,"Could not schedule reminders. Check notification permissions.")}
                }
                return
            case "flightKey":try FlightProvider.setKey(value)
            case "status":
                Task { @MainActor in
                    do {reply(try await FlightProvider.report(args),nil)}catch{reply(nil,"Check your Aviationstack key, internet access and plan.")}
                }
                return
            case "read","write","remove":
                guard let key=args["key"] else {throw SyncError.damaged}
                let path=library.path(key)
                if action=="read" {
                    if fm.fileExists(atPath:path.path){reply(try String(contentsOf:path,encoding:.utf8),nil)}
                    else {reply(NSNull(),nil)}
                    return
                }else if action=="write" {
                    if path==library.url{try library.localWrite(Data(value.utf8),expected:args["expected"])}
                    else{try protectedWrite(Data(value.utf8),path)}
                }else if path != library.url && fm.fileExists(atPath:path.path){try fm.removeItem(at:path)}
            case "preview","scan","pass","export":
                guard let bytes=Data(base64Encoded:value) else {throw SyncError.damaged}
                if action=="pass" {
                    guard PKAddPassesViewController.canAddPasses(),let pass=try? PKPass(data:bytes),let panel=PKAddPassesViewController(pass:pass) else {reply(nil,"Choose a valid, issuer-signed .pkpass on a Wallet-enabled iPhone.");return}
                    panel.delegate=self;present(panel,animated:true)
                }else if action=="export" {try share(bytes,args["name"] ?? "Trip.zip")}
                else if action=="preview" {try preview(bytes)}
                else {
                    DispatchQueue.global(qos:.userInitiated).async {
                        let text=try? scanReceipt(bytes)
                        DispatchQueue.main.async{if let text=text,!text.isEmpty{reply(text,nil)}else{reply(nil,"Could not read this receipt.")}}
                    }
                    return
                }
            default:throw SyncError.damaged
            }
            reply(true,nil)
        } catch {reply(nil,action=="nearby" ? "Check the pairing code on your Mac." : "Unable to complete that action. Check the file or reopen the app.")}
    }
}
func scanReceipt(_ bytes:Data)throws -> String {
    func text(_ image:CGImage)throws -> String {
        let request=VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages=["en-US","es-ES"]
        try VNImageRequestHandler(cgImage:image,options:[:]).perform([request])
        return (request.results ?? []).compactMap{$0.topCandidates(1).first?.string}.joined(separator:"\n")
    }
    var result=""
    if bytes.starts(with:Data("%PDF".utf8)),let doc=PDFDocument(data:bytes),!doc.isLocked {
        for index in 0..<min(20,doc.pageCount) {
            guard let page=doc.page(at:index) else {continue}
            if let body=page.string,body.count>12 {result+=body+"\n"}
            else if let image=page.thumbnail(of:CGSize(width:1500,height:2000),for:.mediaBox).cgImage {result+=try text(image)+"\n"}
        }
    }else if let image=UIImage(data:bytes)?.cgImage {result=try text(image)}
    return String(result.prefix(170000))
}
