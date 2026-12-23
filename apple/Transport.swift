import Foundation
import Network
import Security
import CryptoKit

func connectionParameters(_ secret:Data) -> NWParameters {
    // Apple Network.framework supplies the PSK handshake and record protection.
    let tls=NWProtocolTLS.Options()
    let options=tls.securityProtocolOptions
    let psk=secret.withUnsafeBytes{DispatchData(bytes:$0)}
    let name=Data("WayfarePersonal1".utf8).withUnsafeBytes{DispatchData(bytes:$0)}
    sec_protocol_options_add_pre_shared_key(options,psk as __DispatchData,name as __DispatchData)
    sec_protocol_options_set_min_tls_protocol_version(options,.TLSv12)
    sec_protocol_options_set_max_tls_protocol_version(options,.TLSv12)
    sec_protocol_options_append_tls_ciphersuite(options,tls_ciphersuite_t(rawValue:UInt16(TLS_PSK_WITH_AES_128_GCM_SHA256))!)
    let parameters=NWParameters(tls:tls,tcp:NWProtocolTCP.Options())
    parameters.includePeerToPeer=true
    parameters.prohibitedInterfaceTypes=[.cellular]
    return parameters
}

final class Exchange {
    let socket:NWConnection
    var completed=false
    let done:(Data?)->Void
    init(_ socket:NWConnection, done:@escaping (Data?)->Void){self.socket=socket;self.done=done}
    func end(_ value:Data?){
        guard !completed else {return}
        completed=true
        socket.stateUpdateHandler=nil
        socket.cancel()
        done(value)
    }
    func read(_ length:Int,_ reply:@escaping (Data)->Void){
        guard length>0,length<=maxExchange else {end(nil);return}
        socket.receive(minimumIncompleteLength:length,maximumLength:length){ data,_,_,_ in
            guard let data=data,data.count==length,!self.completed else {self.end(nil);return}
            reply(data)
        }
    }
    func receive(_ reply:@escaping (Data)->Void){
        read(4){ head in
            let count=head.reduce(0){$0*256+Int($1)}
            self.read(count,reply)
        }
    }
    func send(_ data:Data,_ reply:@escaping ()->Void){
        guard data.count<=maxExchange else {end(nil);return}
        var size=UInt32(data.count).bigEndian
        var body=withUnsafeBytes(of:&size){Data($0)}
        body.append(data)
        socket.send(content:body,completion:.contentProcessed{ err in
            if err != nil {self.end(nil)}else if !self.completed {reply()}
        })
    }
    func start(_ ready:@escaping ()->Void){
        socket.stateUpdateHandler={ state in
            switch state {
            case .ready:ready()
            case .failed,.cancelled,.waiting:self.end(nil)
            default:break
            }
        }
        socket.start(queue:.main)
        DispatchQueue.main.asyncAfter(deadline:.now()+24){[weak self] in self?.end(nil)}
    }
}
final class Nearby {
    let library:TravelLibrary
    let service="_wayfaretrip._tcp"
    var listener:NWListener?
    var browser:NWBrowser?
    var active=[UUID:Exchange]()
    var running=false
    var message="Sync off"
    var statusChanged:((Bool,String)->Void)?
    var allowSync:()->Bool={true}
    var lastPair:(String,String)?
    var attempt:UUID?
    var secret:Data?
    var secretURL:URL {library.dir.appendingPathComponent("Nearby.key")}
    var name:String {"Wayfare-"+String(digest(secret ?? Data()).prefix(14))}
    init(_ library:TravelLibrary){
        self.library=library
        if let key=try? Data(contentsOf:secretURL),key.count==24 {secret=key;message="Waiting for the other device"}
    }
    func report(_ text:String,changed:Bool=false){
        message=text;statusChanged?(changed,text)
    }
    func pair(_ code:String?=nil)throws {
        var key=Data(count:24)
        if let input=code {
            guard let decoded=Data(base64Encoded:input.trimmingCharacters(in:.whitespacesAndNewlines)),decoded.count==24 else {throw SyncError.damaged}
            key=decoded
        }else{
            guard key.withUnsafeMutableBytes({SecRandomCopyBytes(kSecRandomDefault,24,$0.baseAddress!)})==errSecSuccess else {throw SyncError.damaged}
        }
        var url=secretURL
        try protectedWrite(key,url)
        var meta=URLResourceValues();meta.isExcludedFromBackup=true
        try? url.setResourceValues(meta)
        stop()
        secret=key
        message="Waiting for a connection"
    }
    func stop(){
        attempt=nil;browser?.cancel();browser=nil;listener?.cancel();listener=nil
        for exchange in Array(active.values){exchange.end(nil)}
        active.removeAll();running=false;lastPair=nil
    }
    func forget() throws {
        if FileManager.default.fileExists(atPath:secretURL.path){try FileManager.default.removeItem(at:secretURL)}
        stop();secret=nil;report("Sync off")
    }
    func status()->Record {["enabled":secret != nil,"message":message,"running":running]}
    func success(_ changed:Bool,_ count:Int) {
        let when=DateFormatter.localizedString(from:Date(),dateStyle:.short,timeStyle:.short)
        report(count>0 ? "Both versions kept · check My Trips for the iPhone copy" : "Synced · "+when,changed:changed)
    }
    func listen(advertise:Bool=true) throws {
        guard listener==nil,let key=secret else {return}
        let server=try NWListener(using:connectionParameters(key))
        listener=server
        if advertise {server.service=NWListener.Service(name:name,type:service)}
        server.stateUpdateHandler={ [weak self,weak server] state in
            guard let self=self,let server=server,self.listener===server else{return}
            switch state {
            case .ready:self.report("Ready · open Wayfare on iPhone")
            case .failed:server.cancel();self.listener=nil;self.report("Check Local Network access, then retry")
            case .waiting:self.report("Waiting for local Wi-Fi access")
            default:break
            }
        }
        server.newConnectionHandler={ [weak self,weak server] socket in
            guard let self=self,self.listener===server,self.active.count<4 else {socket.cancel();return}
            let id=UUID()
            let pipe=Exchange(socket){[weak self] _ in self?.active[id]=nil}
            self.active[id]=pipe
            pipe.start {
                pipe.receive{ input in
                    guard self.allowSync() else {pipe.send(Data("{\"busy\":true}".utf8)){pipe.end(nil)};return}
                    do {
                        let (packet,changed,count)=try self.library.answer(input)
                        self.success(changed,count)
                        pipe.send(packet){pipe.end(nil)}
                    }catch{self.report("Sync paused · check library and file sizes");pipe.end(nil)}
                }
            }
        }
        server.start(queue:.main)
    }
    func discover(){
        guard let key=secret,!running,allowSync() else {return}
        let id=UUID()
        attempt=id;running=true
        report("Looking for your Mac…")
        let options=NWParameters.tcp
        options.includePeerToPeer=true
        let scan=NWBrowser(for:.bonjour(type:service,domain:nil),using:options)
        browser=scan
        scan.browseResultsChangedHandler={ [weak self] found,_ in
            guard let self=self,self.attempt==id else {return}
            for item in found {
                if case let .service(n,_,_,_)=item.endpoint,n==self.name {
                    self.endBrowse()
                    self.connect(item.endpoint,key:key)
                    return
                }
            }
        }
        scan.start(queue:.main)
        DispatchQueue.main.asyncAfter(deadline:.now()+8){[weak self] in
            guard let self=self,self.attempt==id else {return}
            self.endBrowse()
            self.report("Saved offline · open both apps on the same Wi-Fi")
        }
    }
    func endBrowse(){
        attempt=nil;browser?.cancel();browser=nil;running=false
    }
    func connect(_ endpoint:NWEndpoint,key:Data,probe:Bool=true){
        guard !running,allowSync() else {return}
        do{
            let db=try library.load()
            guard let rev=db["revision"] as? String else {throw SyncError.damaged}
            let canProbe=probe && lastPair?.0==rev
            let body=try canProbe ? json(["probe":lastPair!.1]) : json(library.payload(db))
            guard body.count<=maxExchange else {throw SyncError.tooBig}
            running=true
            let id=UUID()
            let pipe=Exchange(NWConnection(to:endpoint,using:connectionParameters(key))){[weak self] result in
                guard let self=self else{return}
                self.active[id]=nil;self.running=false
                guard let result=result,self.secret==key else {self.report("Could not sync · check pairing and Wi-Fi");return}
                do{
                    let packet=try object(result)
                    if packet["current"] as? Bool==true { self.success(false,0);return }
                    if packet["busy"] as? Bool==true || !self.allowSync() { self.report("Finish editing to resume sync");return }
                    if canProbe { self.connect(endpoint,key:key,probe:false);return }
                    guard try self.library.stamp()==rev,let mac=packet["macRevision"] as? String else {throw SyncError.changed}
                    let changed=try self.library.install(packet,from:packet,over:db,phone:true)
                    self.lastPair=(try self.library.stamp(),mac)
                    self.success(changed,packet["conflicts"] as? Int ?? 0)
                }catch{self.report("Saved locally · retry sync after editing")}
            }
            active[id]=pipe
            pipe.start {pipe.send(body){pipe.receive{pipe.end($0)}}}
        }catch{report("Check the library · transfer limit is 48 MB per exchange")}
    }
}

