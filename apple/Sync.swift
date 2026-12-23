import Foundation
import Network
import CryptoKit
import Security

typealias Record = [String:Any]
enum SyncError:Error {case damaged, tooBig, changed, disconnected}
let maxExchange = 48 * 1024 * 1024
func json(_ x:Any) throws -> Data {
    try JSONSerialization.data(withJSONObject:x,options:[.sortedKeys,.withoutEscapingSlashes])
}
func object(_ data:Data) throws -> Record {
    guard let value=try JSONSerialization.jsonObject(with:data) as? Record else {throw SyncError.damaged}
    return value
}
func digest(_ data:Data)->String {SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()}
func protectedWrite(_ data:Data,_ url:URL) throws {
    #if os(iOS)
    try data.write(to:url,options:[.atomic,.completeFileProtection])
    #else
    try data.write(to:url,options:.atomic)
    try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:url.path)
    #endif
}
struct TravelLibrary {
    let dir:URL
    func path(_ key:String)->URL {
        dir.appendingPathComponent(key=="wayfare.workspaces.v1" ? "Library.json" : digest(Data(key.utf8))+".data")
    }
    var url:URL {path("wayfare.workspaces.v1")}
    var fm:FileManager {FileManager.default}
    func load() throws -> Record {try object(Data(contentsOf:url))}
    func localWrite(_ data:Data,expected:String?) throws {
        var record=try object(data)
        if fm.fileExists(atPath:url.path) {
            guard let expected=expected else {throw SyncError.changed}
            record["syncBase"]=try load()["syncBase"]
            try save(json(record),expected:expected)
        } else {
            try save(data,expected:expected)
        }
    }
    func stamp() throws -> String {try load()["revision"] as? String ?? ""}
    func save(_ data:Data, expected:String?) throws {
        #if os(macOS)
        // Serialize the revision check and atomic replacement with the local HTTPS service.
        let lock=open(dir.appendingPathComponent(".library.lock").path,O_RDWR|O_CREAT,0o600)
        guard lock>=0 else {throw SyncError.disconnected}
        defer {_ = close(lock)}
        guard flock(lock,LOCK_EX)==0 else {throw SyncError.disconnected}
        defer {_ = flock(lock,LOCK_UN)}
        #endif
        if let expected=expected,try stamp() != expected {throw SyncError.changed}
        try protectedWrite(data,url)
    }
    static func hashes(_ db:Record) throws -> [String:String] {
        var out=[String:String]()
        for section in ["trips","trash"] {
            guard let trips=db[section] as? [Record] else {throw SyncError.damaged}
            for trip in trips {
                guard let id=trip["id"] as? String,out[id]==nil,trip["files"] is [Record],
                  let days=trip["days"] as? [Record], !days.isEmpty else {throw SyncError.damaged}
                out[id]=section+"-"+digest(try json(trip))
            }
        }
        return out
    }
    static func docs(_ db:Record) throws -> [String:Int] {
        var out=[String:Int]()
        for trip in ((db["trips"] as? [Record]) ?? []) + ((db["trash"] as? [Record]) ?? []) {
            for file in trip["files"] as? [Record] ?? [] {
                guard let id=file["id"] as? String, let size=file["size"] as? Int,size>=0,
                      out[id]==nil || out[id]==size else {throw SyncError.damaged}
                out[id]=size
            }
        }
        return out
    }
    func payload(_ db:Record, known:Set<String>=[]) throws -> Record {
        var files=[String:String](), size=0
        for (key,count) in try Self.docs(db) where !known.contains(key) {
            let bytes=try Data(contentsOf:path("file:"+key))
            size+=bytes.count
            guard size<maxExchange else {throw SyncError.tooBig}
            guard let text=String(data:bytes,encoding:.utf8),let raw=try object(bytes)["data"] as? String,
                  Data(base64Encoded:raw)?.count==count else {throw SyncError.damaged}
            files[key]=text
        }
        var output:Record=["v":1,"trips":db["trips"]!,"trash":db["trash"]!,"files":files,
                           "base":db["syncBase"] as? [String:String] ?? [:]]
        if let routes=try? Data(contentsOf:path("saved-routes")),routes.count<2_000_000,let r=try? object(routes){output["routes"]=r}
        return output
    }
    // The phone carries the common ancestor. Neither device relies on its clock.
    static func reconcile(_ mac:Record,_ phone:Record) throws -> (Record,Int) {
        guard phone["v"] as? Int == 1,let base=phone["base"] as? [String:String] else {throw SyncError.damaged}
        let mh=try hashes(mac),ph=try hashes(phone)
        var db=mac, conflicts=0
        var active=mac["trips"] as! [Record], trash=mac["trash"] as! [Record]
        func remove(_ id:String){
            active.removeAll{$0["id"] as? String == id}
            trash.removeAll{$0["id"] as? String == id}
        }
        for section in ["trips","trash"] {
            for var trip in phone[section] as! [Record] {
                let id=trip["id"] as! String
                if mh[id]==ph[id] || ph[id]==base[id] {continue}
                if mh[id] != base[id] {
                    let copy="conflict-"+digest(Data((id+(ph[id] ?? "")).utf8))
                    if mh[copy] != nil {continue}
                    trip["id"]=copy
                    trip["name"]=(trip["name"] as? String ?? "Trip")+" · iPhone copy"
                    conflicts+=1
                    active.append(trip)
                } else {
                    if section=="trips",let i=active.firstIndex(where:{$0["id"] as? String==id}){active[i]=trip}
                    else if section=="trash",let i=trash.firstIndex(where:{$0["id"] as? String==id}){trash[i]=trip}
                    else {
                        remove(id)
                        if section=="trips" { active.append(trip) } else {trash.append(trip)}
                    }
                }
            }
        }
        // A purge only follows an already shared trash transition.
        for (id,prior) in base where ph[id]==nil && prior==mh[id] && prior.hasPrefix("trash-") {remove(id)}
        guard !active.isEmpty else {throw SyncError.changed}
        db["trips"]=active;db["trash"]=trash
        return (db,conflicts)
    }
    func install(_ result:Record, from packet:Record, over db:Record, phone:Bool) throws -> Bool {
        guard packet["v"] as? Int==1,let sent=packet["files"] as? [String:String],
              let expected=db["revision"] as? String,let list=result["trips"] as? [Record], !list.isEmpty else {throw SyncError.damaged}
        let hashes=try Self.hashes(result)
        let changed=try hashes != Self.hashes(db)
        var next=db
        if changed {
            next["trips"]=list;next["trash"]=result["trash"]
            if !list.contains(where:{$0["id"] as? String == db["current"] as? String}) { next["current"]=list[0]["id"] }
            next["history"]=[Record]();next["future"]=[Record]()
            next["revision"]=UUID().uuidString
        }
        let newBase=phone && (db["syncBase"] as? [String:String]) != hashes
        if phone {next["syncBase"]=hashes}
        for (key,count) in try Self.docs(result) {
            let file=path("file:"+key)
            if fm.fileExists(atPath:file.path){continue}
            guard let text=sent[key],let raw=try object(Data(text.utf8))["data"] as? String,
                  Data(base64Encoded:raw)?.count==count else {throw SyncError.damaged}
            try protectedWrite(Data(text.utf8),file)
        }
        if let routes=packet["routes"] as? Record {
            let file=path("saved-routes")
            var merged=(try? object(Data(contentsOf:file))) ?? [:]
            let old=merged.count
            merged.merge(routes){a,_ in a}
            if old != merged.count {try protectedWrite(json(merged),file)}
        }
        if changed || newBase {try save(json(next),expected:expected)}
        return changed
    }
    func answer(_ request:Data) throws -> (Data,Bool,Int) {
        let msg=try object(request),db=try load()
        if let probe=msg["probe"] as? String {
            return (try json(["current":probe == db["revision"] as? String]),false,0)
        }
        let (next,conflicts)=try Self.reconcile(db,msg)
        let incoming=msg["files"] as? [String:String] ?? [:]
        var reply=try payload(next,known:Set(incoming.keys))
        reply["conflicts"]=conflicts
        let encoded=try json(reply)
        guard encoded.count<=maxExchange else {throw SyncError.tooBig}
        let changed=try install(next,from:msg,over:db,phone:false)
        var response=reply
        response["macRevision"]=try stamp()
        return (try json(response),changed,conflicts)
    }
}

