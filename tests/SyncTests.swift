import Foundation
import Network

@main struct Test {
    static func main() throws {
        let fm=FileManager.default, root=fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let a=TravelLibrary(dir:root.appendingPathComponent("mac")),b=TravelLibrary(dir:root.appendingPathComponent("phone"))
        for lib in [a,b] {try fm.createDirectory(at:lib.dir,withIntermediateDirectories:true)}
        let file:Record=["id":"receipt","size":2]
        let trip:Record=["id":"trip","name":"Travel","days":[["id":"d"]],"files":[file]]
        var db:Record=["revision":"first","trips":[trip],"trash":[Record](),"current":"trip"]
        db["syncBase"]=try TravelLibrary.hashes(db)
        try a.save(json(db),expected:nil)
        try b.save(json(db),expected:nil)
        for lib in [a,b] {try protectedWrite(json(["data":Data("ok".utf8).base64EncodedString()]),lib.path("file:receipt"))}
        func edit(_ lib:TravelLibrary,_ name:String)throws{
            var d=try lib.load(),items=d["trips"] as! [Record]
            let old=d["revision"] as! String
            items[0]["name"]=name
            d["trips"]=items;d["revision"]=UUID().uuidString
            try lib.localWrite(json(d),expected:old)
        }
        try edit(a,"Mac")
        try edit(b,"Phone")
        let req=try json(b.payload(b.load()))
        let (_,changed,count)=try a.answer(req)
        precondition(changed && count==1)
        let (result,changedAgain,_)=try a.answer(req)
        precondition(!changedAgain)
        let msg=try object(result)
        _=try b.install(msg,from:msg,over:b.load(),phone:true)
        let trips=try b.load()["trips"] as! [Record]
        precondition(trips.count==2 && trips[0]["name"] as? String=="Mac" && trips[1]["name"] as? String=="Phone · iPhone copy")
        do{try b.localWrite(json(db),expected:"first");fatalError("stale update")}catch SyncError.changed{}
        try edit(b,"From iPhone")
        var next=try b.load(),items=next["trips"] as! [Record]
        items[0]["files"]=[file,["id":"second","size":2]]
        next["trips"]=items
        try protectedWrite(json(next),b.url)
        try fm.copyItem(at:b.path("file:receipt"),to:b.path("file:second"))
        let server=Nearby(a),client=Nearby(b)
        try server.pair()
        try client.pair()
        try server.listen(advertise:false)
        var stage=0
        client.statusChanged={changed,text in
            print(stage,text)
            if stage==0 {
                precondition(text.contains("Could not sync") && !fm.fileExists(atPath:a.path("file:second").path))
                stage=1
                try! client.pair(server.secret!.base64EncodedString())
                send()
            }else if stage==1{
                let d=try! a.load()["trips"] as! [Record]
                precondition(d.count==2 && d[0]["name"] as? String=="From iPhone" && fm.fileExists(atPath:a.path("file:second").path))
                stage=2;try! edit(a,"From Mac");send()
            }else if stage==2 {
                let d=try! b.load()["trips"] as! [Record]
                precondition(changed && d[0]["name"] as? String=="From Mac")
                stage=3;send()
            }else {
                precondition(!changed && text.contains("Synced"))
                try! fm.removeItem(at:root)
                print("Two-way TLS sync, unpaired rejection, protected revision, attachments, conflict, retry and probe passed")
                exit(0)
            }
        }
        func send(){
            let port=server.listener!.port!
            client.connect(.hostPort(host:"127.0.0.1",port:port),key:client.secret!)
        }
        server.statusChanged={_,s in if s.contains("Ready"){ send() }}
        DispatchQueue.main.asyncAfter(deadline:.now()+32){print("Timeout");exit(2)}
        dispatchMain()
    }
}
